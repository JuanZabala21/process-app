import 'dotenv/config';
import express from 'express';
import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import bcrypt from 'bcryptjs';
import pg from 'pg';
import path from 'node:path';

const { DATABASE_URL, SESSION_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME } = process.env;
if (!DATABASE_URL || !SESSION_SECRET || SESSION_SECRET.length < 32) throw new Error('Configure DATABASE_URL and a SESSION_SECRET of at least 32 characters');
const pool = new pg.Pool({ connectionString: DATABASE_URL });
const app = express();
const clients = new Set<express.Response>();
function broadcast() { for (const client of clients) client.write('event: jobs\ndata: changed\n\n'); }
if (process.env.NODE_ENV === 'production') app.set('trust proxy', 1);
app.use(express.json());
app.use(session({ store: new (connectPgSimple(session))({ pool, createTableIfMissing: true }), secret: SESSION_SECRET, resave: false, saveUninitialized: false, cookie: { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 1000 * 60 * 60 * 12 } }));
declare module 'express-session' { interface SessionData { user?: { id: number; name: string; email: string; role?: string } } }
const statuses = ['pendiente', 'diseno', 'produccion', 'terminado', 'entregado'];
async function init() {
 await pool.query(`CREATE TABLE IF NOT EXISTS users (id SERIAL PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL); CREATE TABLE IF NOT EXISTS jobs (id SERIAL PRIMARY KEY, title TEXT NOT NULL, client TEXT NOT NULL, material TEXT NOT NULL DEFAULT '', dimensions TEXT NOT NULL DEFAULT '', quantity INTEGER NOT NULL DEFAULT 1, due_date DATE, assignee TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'pendiente', created_at TIMESTAMPTZ NOT NULL DEFAULT now());`);
 await pool.query(`DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='users' AND column_name='role') THEN ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user'; UPDATE users SET role='admin' WHERE id=(SELECT min(id) FROM users); END IF; END $$; ALTER TABLE jobs ADD COLUMN IF NOT EXISTS created_by INTEGER REFERENCES users(id); ALTER TABLE jobs ADD COLUMN IF NOT EXISTS due_time TIME;`);
 const count = await pool.query('SELECT count(*)::int AS count FROM users');
 if (count.rows[0].count === 0) {
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD || ADMIN_PASSWORD.length < 8) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (minimum 8 characters) to create the first user');
  await pool.query("INSERT INTO users (name,email,password_hash,role) VALUES ($1,$2,$3,'admin') ON CONFLICT (email) DO NOTHING", [ADMIN_NAME || 'Administrador', ADMIN_EMAIL.trim().toLowerCase(), await bcrypt.hash(ADMIN_PASSWORD, 12)]);
 }
}
app.post('/api/login', async (req, res) => {
 try { const result = await pool.query('SELECT * FROM users WHERE email=$1', [String(req.body.email || '').trim().toLowerCase()]); const user = result.rows[0];
  if (!user || !(await bcrypt.compare(String(req.body.password || ''), user.password_hash))) return res.status(401).json({ error: 'Correo o contraseña incorrectos' });
  req.session.regenerate(err => { if (err) return res.status(500).json({error:'No se pudo iniciar sesión'}); req.session.user = { id: user.id, name: user.name, email: user.email, role: user.role }; req.session.save(e => e ? res.status(500).json({error:'No se pudo iniciar sesión'}) : res.json(req.session.user)); });
 } catch { res.status(500).json({error:'Error del servidor'}); }
});
app.get('/api/me', async (req,res) => { if (!req.session.user) return res.status(401).json({error:'No autenticado'}); try { const result=await pool.query('SELECT id,name,email,role FROM users WHERE id=$1',[req.session.user.id]); if (!result.rowCount) return res.status(401).json({error:'No autenticado'}); req.session.user=result.rows[0]; res.json(result.rows[0]); } catch { res.status(500).json({error:'Error del servidor'}); } });
app.post('/api/logout', (req,res) => req.session.destroy(() => { res.clearCookie('connect.sid'); res.json({ok:true}); }));
app.use('/api', (req,res,next) => req.session.user ? next() : res.status(401).json({error:'Inicia sesión para continuar'}));
app.get('/api/analytics', async (req,res) => {
 try {
  const admin=await pool.query('SELECT role FROM users WHERE id=$1',[req.session.user!.id]);
  if(admin.rows[0]?.role!=='admin') return res.status(403).json({error:'Solo un administrador puede consultar las analíticas'});
  const period=String(req.query.period || 'day');
  const settings:Record<string,{step:string;count:number;format:string}>={day:{step:'1 day',count:14,format:'YYYY-MM-DD'},month:{step:'1 month',count:12,format:'YYYY-MM'},year:{step:'1 year',count:5,format:'YYYY'}};
  const config=settings[period]; if(!config) return res.status(400).json({error:'Período inválido'});
  const result=await pool.query(`WITH periods AS (SELECT generate_series(date_trunc($1, now() AT TIME ZONE 'America/Caracas') - ($2::int - 1) * $3::interval, date_trunc($1, now() AT TIME ZONE 'America/Caracas'), $3::interval) AS period), counts AS (SELECT date_trunc($1, created_at AT TIME ZONE 'America/Caracas') AS period, count(*)::int AS count FROM jobs GROUP BY 1) SELECT to_char(periods.period, $4) AS period, COALESCE(counts.count, 0)::int AS count FROM periods LEFT JOIN counts USING (period) ORDER BY periods.period`,[period,config.count,config.step,config.format]);
  res.json(result.rows);
 } catch { res.status(500).json({error:'No se pudieron cargar las analíticas'}); }
});
app.get('/api/users', async (_req,res) => { try { const result=await pool.query('SELECT id,name FROM users ORDER BY lower(name),id'); res.json(result.rows); } catch { res.status(500).json({error:'No se pudieron cargar los usuarios'}); } });
app.post('/api/users', async (req,res) => { try { const admin=await pool.query('SELECT role FROM users WHERE id=$1',[req.session.user!.id]); if (admin.rows[0]?.role!=='admin') return res.status(403).json({error:'Solo un administrador puede crear usuarios'}); const {name,email,password}=req.body; if (typeof name!=='string'||!name.trim()||typeof email!=='string'||!/^\S+@\S+\.\S+$/.test(email.trim())||typeof password!=='string'||password.length<8||Buffer.byteLength(password,'utf8')>72) return res.status(400).json({error:'Indica nombre, correo válido y contraseña de al menos 8 caracteres (máximo 72 bytes)'}); const result=await pool.query("INSERT INTO users (name,email,password_hash,role) VALUES ($1,$2,$3,'user') RETURNING id,name,email,role",[name.trim(),email.trim().toLowerCase(),await bcrypt.hash(password,12)]); broadcast(); res.status(201).json(result.rows[0]); } catch (error) { if ((error as {code?:string}).code==='23505') return res.status(409).json({error:'Ya existe un usuario con ese correo'}); res.status(500).json({error:'No se pudo crear el usuario'}); } });
app.get('/api/events', (req,res) => { res.set({'Content-Type':'text/event-stream','Cache-Control':'no-cache, no-transform','Connection':'keep-alive','X-Accel-Buffering':'no'}); res.flushHeaders(); res.write(': conectado\n\n'); clients.add(res); const heartbeat=setInterval(()=>res.write(': latido\n\n'),25000); req.on('close',()=>{clearInterval(heartbeat);clients.delete(res)}); });
app.get('/api/jobs', async (_req,res) => { try { const result = await pool.query("SELECT jobs.*, users.name AS creator_name, to_char(due_date, 'YYYY-MM-DD') AS due_date, to_char(due_time, 'HH24:MI') AS due_time FROM jobs LEFT JOIN users ON users.id=jobs.created_by ORDER BY jobs.created_at DESC"); res.json(result.rows); } catch { res.status(500).json({error:'No se pudieron cargar los trabajos'}); } });
function validDueTime(date:unknown,time:unknown) { return time===undefined || time===null || time==='' || (Boolean(date) && typeof time==='string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(time)); }
app.post('/api/jobs', async (req,res) => { try {
 const {title,client,material,dimensions,quantity,due_date,due_time,assignee,notes,status} = req.body;
 if (!String(title || '').trim() || !String(client || '').trim() || !statuses.includes(status) || !Number.isInteger(Number(quantity)) || Number(quantity) < 1 || !validDueTime(due_date,due_time)) return res.status(400).json({error:'Revisa los datos y la fecha y hora de entrega'});
 const result = await pool.query('INSERT INTO jobs (title,client,material,dimensions,quantity,due_date,assignee,notes,status,created_by,due_time) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id',[title.trim(),client.trim(),material || '',dimensions || '',quantity,due_date || null,assignee || '',notes || '',status,req.session.user!.id,due_time || null]); broadcast(); res.status(201).json(result.rows[0]);
 } catch { res.status(400).json({error:'No se pudo guardar el trabajo. Revisa los datos.'}); } });
app.patch('/api/jobs/:id', async (req,res) => { try { if (!statuses.includes(req.body.status)) return res.status(400).json({error:'Estado inválido'}); const result = await pool.query('UPDATE jobs SET status=$1 WHERE id=$2 RETURNING id',[req.body.status,req.params.id]); if (!result.rowCount) return res.status(404).json({error:'Trabajo no encontrado'}); broadcast(); res.json(result.rows[0]); } catch { res.status(500).json({error:'No se pudo actualizar el trabajo'}); } });
async function requireAdmin(req:express.Request,res:express.Response,next:express.NextFunction) { try { const result=await pool.query('SELECT role FROM users WHERE id=$1',[req.session.user!.id]); if(result.rows[0]?.role!=='admin') return res.status(403).json({error:'Solo un administrador puede editar o eliminar trabajos'}); next(); } catch { res.status(500).json({error:'No se pudieron comprobar los permisos'}); } }
app.put('/api/jobs/:id', requireAdmin, async (req,res) => { try {
 const {title,client,material,dimensions,quantity,due_date,due_time,assignee,notes}=req.body;
 if (typeof title!=='string'||!title.trim()||typeof client!=='string'||!client.trim()||!Number.isInteger(Number(quantity))||Number(quantity)<1||![material,dimensions,assignee,notes].every(v=>typeof v==='string')||!validDueTime(due_date,due_time)||(due_date!==null && due_date!=='' && (typeof due_date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(due_date)))) return res.status(400).json({error:'Revisa los datos del trabajo'});
 const result=await pool.query("UPDATE jobs SET title=$1,client=$2,material=$3,dimensions=$4,quantity=$5,due_date=$6,assignee=$7,notes=$8,due_time=CASE WHEN $6::date IS NULL THEN NULL WHEN $11::boolean THEN $12::time ELSE due_time END WHERE id=$9 AND EXISTS (SELECT 1 FROM users WHERE id=$10 AND role='admin') RETURNING id",[title.trim(),client.trim(),material,dimensions,quantity,due_date||null,assignee,notes,req.params.id,req.session.user!.id,due_time!==undefined,due_time||null]);
 if(!result.rowCount) return res.status(404).json({error:'Trabajo no encontrado o no tienes permiso para editarlo'});
 broadcast(); res.json(result.rows[0]);
 } catch(error) { if ((error as {code?:string}).code==='22008') return res.status(400).json({error:'Fecha de entrega inválida'}); res.status(500).json({error:'No se pudo editar el trabajo'}); } });
app.delete('/api/jobs/:id', requireAdmin, async (req,res) => { try { const result=await pool.query("DELETE FROM jobs WHERE id=$1 AND EXISTS (SELECT 1 FROM users WHERE id=$2 AND role='admin') RETURNING id",[req.params.id,req.session.user!.id]); if(!result.rowCount) return res.status(404).json({error:'Trabajo no encontrado o no tienes permiso para eliminarlo'}); broadcast(); res.json({ok:true}); } catch { res.status(500).json({error:'No se pudo eliminar el trabajo'}); } });
app.use(express.static(path.resolve('dist')));
app.get('/{*splat}', (_req,res) => res.sendFile(path.resolve('dist/index.html')));
init().then(() => app.listen(Number(process.env.PORT) || 3001, () => console.log('Servidor iniciado'))).catch(error => { console.error(error); process.exit(1); });
