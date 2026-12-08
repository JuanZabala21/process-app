import { useEffect, useState } from 'react';
import { ChevronDown, UsersRound } from 'lucide-react';
import './creator-filter.css';

type Employee = { id:number; name:string };
export default function CreatorFilter({selected,onChange}:{selected:number[];onChange:(ids:number[])=>void}) {
 const [users,setUsers]=useState<Employee[]>([]),[error,setError]=useState(''),[loading,setLoading]=useState(true);
 useEffect(()=>{
  let active=true;
  const load=async()=>{try{const response=await fetch('/api/users');if(!response.ok)throw new Error('No se pudieron cargar los usuarios');const data=await response.json();if(active){setUsers(data);setError('')}}catch(e){if(active)setError((e as Error).message)}finally{if(active)setLoading(false)}};
  void load();const events=new EventSource('/api/events');events.onopen=()=>void load();events.addEventListener('jobs',()=>void load());
  return()=>{active=false;events.close()};
 },[]);
 return <details className="creator-filter"><summary><UsersRound size={16}/><span>{selected.length ? `Creado por (${selected.length})` : 'Creado por'}</span><ChevronDown size={15}/></summary><div className="creator-menu"><div className="creator-menu-heading"><strong>Creado por</strong><button type="button" onClick={()=>onChange([])} disabled={!selected.length}>Limpiar</button></div><p>Selecciona uno o varios usuarios.</p>{loading && <span className="creator-message">Cargando usuarios...</span>}{error && <span className="creator-message" role="alert">{error}</span>}<div className="creator-list">{users.map(employee=><label key={employee.id}><input type="checkbox" checked={selected.includes(employee.id)} onChange={e=>onChange(e.target.checked?[...selected,employee.id]:selected.filter(id=>id!==employee.id))}/><span>{employee.name}</span><small>#{employee.id}</small></label>)}</div>{!loading&&!error&&users.length===0 && <span className="creator-message">No hay usuarios disponibles.</span>}</div></details>;
}
