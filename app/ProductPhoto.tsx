'use client';
import {useState,useRef} from 'react';
import type {ReactNode} from 'react';

export function Thumbnail({revision,fallback=null}:{revision:string,fallback?:ReactNode}){
 const [failed,setFailed]=useState('');
 if(!revision||failed===revision)return fallback;
 return <img src={'/api/photos/'+revision} alt="" loading="lazy" onError={()=>setFailed(revision)}
  style={{width:fallback?'100%':48,height:fallback?124:48,borderRadius:10,objectFit:'contain',background:'white',display:'inline-block',verticalAlign:'middle'}}/>;
}

async function prepare(file:File){
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>16*1024*1024)throw Error();
 const img=await createImageBitmap(file);
 try{
  const canvas=document.createElement('canvas');
  const ratio=Math.min(1,640/Math.max(img.width,img.height));
  canvas.width=Math.max(1,Math.round(img.width*ratio));
  canvas.height=Math.max(1,Math.round(img.height*ratio));
  const ctx=canvas.getContext('2d');
  if(!ctx)throw Error();
  ctx.fillStyle='#fff';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(img,0,0,canvas.width,canvas.height);
  for(const quality of [0.82,0.68,0.5]){
   const data=canvas.toDataURL('image/jpeg',quality);
   if(data.length<345000)return data;
  }
  throw Error();
 }finally{img.close()}
}

export default function ProductPhoto({revision}:{revision:string}){
 const [value,setValue]=useState('');
 const [status,setStatus]=useState('');
 const picker=useRef<HTMLInputElement>(null);
 const preview=value==='remove'?'':value||(revision?'/api/photos/'+revision:'');
 function reset(next:string){
  if(picker.current){picker.current.value='';picker.current.setCustomValidity('')}
  setValue(next);setStatus('');
 }
 return <div style={{gridColumn:'1 / -1',minWidth:0,maxWidth:'100%',marginBlock:8}}>
  <input type="hidden" name="oldPhoto" value={revision}/>
  <input type="hidden" name="photo" value={value}/>
  <label>Product photo (optional)
   <input type="file" ref={picker} accept="image/jpeg,image/png,image/webp"
    style={{display:'block',width:'100%',maxWidth:'100%',boxSizing:'border-box',fontSize:14,padding:8}}
    onChange={async e=>{
     const el=e.currentTarget,file=el.files?.[0];
     if(!file){reset('');return}
     el.setCustomValidity('Wait for the photo preview.');
     setStatus('Preparing photo...');
     try{
      const data=await prepare(file);
      if(el.files?.[0]!==file)return;
      setValue(data);setStatus('');el.setCustomValidity('');
     }catch{
      if(el.files?.[0]!==file)return;
      const msg='Choose a JPEG, PNG or WebP up to 16 MB.';
      setStatus(msg);el.setCustomValidity(msg);
     }
    }}/>
  </label>
  {status&&<p role="status">{status}</p>}
  {preview&&<img src={preview} alt="Product preview" width={86} height={86} style={{objectFit:'contain',borderRadius:10,marginRight:10,verticalAlign:'middle'}}/>}
  {value==='remove'&&<p>Photo will be removed when you save.</p>}
  {(status||value||revision)&&<button type="button" style={{width:'auto',background:'#e4efe7',color:'#154d3d'}}
   onClick={()=>reset(value||status?'':'remove')}>{status?'Cancel':value?'Undo photo change':'Remove photo'}</button>}
 </div>;
}
