'use client';
import {useState} from 'react';
export default function DeliveryPin(){
 const [pin,setPin]=useState('');
 const [status,setStatus]=useState('');
 function locate(){
  if(!navigator.geolocation){setStatus('Paste the coordinates from your map.');return}
  setStatus('Finding location...');
  navigator.geolocation.getCurrentPosition(({coords})=>{
   setPin(coords.latitude.toFixed(7)+', '+coords.longitude.toFixed(7));
   setStatus('Check that this is the delivery address.');
  },()=>setStatus('Location unavailable. Paste the coordinates from your map.'),{enableHighAccuracy:true,timeout:10000});
 }
 return <>
  <p>Delivery within 20 km of Pavagada Circle (Shani Mahatma Temple). Your chosen area sets the fee. The delivery pin is saved with your order.</p>
  <label>Delivery pin (latitude, longitude)<input name="pin" required maxLength={80} value={pin} onChange={e=>setPin(e.target.value)} placeholder="Paste coordinates from Maps"/></label>
  <button type="button" onClick={locate}>Use my current location</button>
  <p role="status">{status}</p>
 </>;
}
