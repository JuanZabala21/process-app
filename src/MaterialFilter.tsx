import { ChevronDown, Layers3 } from 'lucide-react';
import './creator-filter.css';

export const normalizeMaterial=(material:string)=>material.trim().toLocaleLowerCase('es');
export default function MaterialFilter({materials,selected,onChange}:{materials:string[];selected:string[];onChange:(values:string[])=>void}) {
 const entries=new Map<string,string>();for(const material of materials){const key=normalizeMaterial(material);if(key&&!entries.has(key))entries.set(key,material.trim())}for(const key of selected)if(!entries.has(key))entries.set(key,key);
 const options=[...entries].sort((a,b)=>a[1].localeCompare(b[1],'es'));
 return <details className="creator-filter"><summary><Layers3 size={16}/><span>{selected.length?`Materiales (${selected.length})`:'Materiales'}</span><ChevronDown size={15}/></summary><div className="creator-menu"><div className="creator-menu-heading"><strong>Materiales</strong><button type="button" disabled={!selected.length} onClick={()=>onChange([])}>Limpiar</button></div><p>Selecciona uno o varios materiales.</p><div className="creator-list">{options.map(([key,name])=><label key={key}><input type="checkbox" checked={selected.includes(key)} onChange={e=>onChange(e.target.checked?[...selected,key]:selected.filter(value=>value!==key))}/><span>{name}</span></label>)}</div>{options.length===0 && <span className="creator-message">No hay materiales registrados.</span>}</div></details>;
}
