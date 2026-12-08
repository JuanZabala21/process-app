import { useEffect, useState } from 'react';
import { BarChart3, CalendarDays } from 'lucide-react';
import './analytics.css';

type Period = 'day' | 'month' | 'year';
type Point = { period: string; count: number };
const options: { id: Period; label: string; range: string }[] = [
 { id: 'day', label: 'Día', range: 'Últimos 14 días' },
 { id: 'month', label: 'Mes', range: 'Últimos 12 meses' },
 { id: 'year', label: 'Año', range: 'Últimos 5 años' },
];
function label(value:string, period:Period) {
 if(period==='year') return value;
 const date=new Date(value+(period==='month'?'-01':'')+'T12:00:00');
 return date.toLocaleDateString('es-VE',period==='day'?{day:'numeric',month:'short'}:{month:'short',year:'2-digit'});
}
type StatusSummary = { id:string; name:string; count:number };
const statusColors:Record<string,string>={pendiente:'#a8b7a8',diseno:'#a99acb',produccion:'#e3ad81',terminado:'#8db4cf',entregado:'#80ae8b'};
export default function Analytics({revision,statuses}:{revision:number;statuses:StatusSummary[]}) {
 const [period,setPeriod]=useState<Period>('day'), [points,setPoints]=useState<Point[]>([]), [loading,setLoading]=useState(true), [error,setError]=useState('');
 useEffect(()=>{const controller=new AbortController();setLoading(true);setError('');fetch('/api/analytics?period='+period,{signal:controller.signal}).then(async response=>{if(!response.ok) throw new Error((await response.json()).error || 'No se pudieron cargar las analíticas');return response.json()}).then(setPoints).catch(e=>{if(e.name!=='AbortError')setError(e.message)}).finally(()=>{if(!controller.signal.aborted)setLoading(false)});return()=>controller.abort()},[period,revision]);
 const max=Math.max(1,...points.map(p=>p.count)), total=points.reduce((sum,p)=>sum+p.count,0), current=points.at(-1)?.count ?? 0;
 const statusTotal=statuses.reduce((sum,status)=>sum+status.count,0);
 let offset=0;
 const segments=statuses.map(status=>{const start=offset;offset+=statusTotal?status.count/statusTotal*100:0;return `${statusColors[status.id]} ${start}% ${offset}%`}).join(', ');
 return <div className="content analytics-content"><div className="heading analytics-heading"><div><div className="eyebrow"><span/> INFORMACIÓN DEL NEGOCIO</div><h1>Analíticas</h1><p>Un vistazo a los pedidos creados en tu taller.</p></div></div><div className="analytics-summary"><div><div className="analytics-icon"><BarChart3 size={20}/></div><span>Pedidos en el período</span><strong>{loading?'—':total}</strong><small>{options.find(o=>o.id===period)?.range}</small></div><div><div className="analytics-icon soft"><CalendarDays size={20}/></div><span>{period==='day'?'Hoy':period==='month'?'Este mes':'Este año'}</span><strong>{loading?'—':current}</strong><small>Pedidos creados</small></div></div><div className="analytics-charts"><section className="chart-card" aria-labelledby="chart-title"><div className="chart-header"><div><h2 id="chart-title">Pedidos en el tiempo</h2><p>Según la fecha de creación · hora de Caracas</p></div><div className="period-tabs" aria-label="Agrupar pedidos por"><span>Agrupar por</span>{options.map(o=><button key={o.id} type="button" aria-pressed={period===o.id} className={period===o.id?'active':''} onClick={()=>setPeriod(o.id)}>{o.label}</button>)}</div></div>{error?<div className="error" role="alert">{error}</div>:loading?<div className="chart-empty">Cargando datos...</div>:<><div className="chart-info"><strong>{options.find(o=>o.id===period)?.range}</strong><span>Pedidos creados</span></div><div className="chart-scroll"><div className="chart-bars" role="img" aria-label={'Gráfico de pedidos: '+points.map(p=>`${label(p.period,period)}: ${p.count}`).join(', ')}>{points.map(p=><div className="chart-column" key={p.period}><span className="chart-value">{p.count}</span><div className="chart-track"><div className="chart-bar" style={{height: `${p.count/max*100}%`}} title={`${label(p.period,period)}: ${p.count} pedidos`}/></div><span className="chart-label">{label(p.period,period)}</span></div>)}</div></div>{total===0 && <p className="chart-hint">Todavía no hay pedidos en este período.</p>}</>}</section><section className="chart-card donut-card" aria-labelledby="donut-title"><div className="chart-header"><div><h2 id="donut-title">Pedidos por proceso</h2><p>Estado actual · todos los pedidos</p></div></div><div className="donut-layout"><div className="donut" role="img" aria-label={'Distribución actual: '+statuses.map(s=>`${s.name}: ${s.count}`).join(', ')} style={{background:statusTotal?`conic-gradient(${segments})`:'#edf1ed'}}><div className="donut-center"><strong>{statusTotal}</strong><span>pedidos</span></div></div><ul className="donut-legend">{statuses.map(s=><li key={s.id}><span className="legend-label"><i style={{background:statusColors[s.id]}}/>{s.name}</span><strong>{s.count}</strong><span className="legend-percent">{statusTotal?Math.round(s.count/statusTotal*100):0}%</span></li>)}</ul></div>{statusTotal===0 && <p className="chart-hint">Todavía no hay pedidos registrados.</p>}</section></div></div>;
}
