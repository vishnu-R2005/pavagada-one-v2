import {redirect} from 'next/navigation';
import {currentRole} from './session';
import {submit} from './actions';
export default async function Home({searchParams}:{searchParams:Promise<{new?:string,error?:string}>}){
 const role=await currentRole();
 if(role)redirect('/'+role);
 const q=await searchParams,create=q.new==='1';
 return <><small>ACCOUNT ACCESS</small><h1>{create?'Create account':'Welcome back'}</h1>
 <p>{create?'Register as a customer.':'Sign in to Pavagada One.'}</p>
 <form action={submit}>
 <input type="hidden" name="mode" value={create?'register':'login'}/>
 <label>Mobile number<input type="tel" name="phone" required autoComplete="tel-national" pattern="[6-9][0-9]{9}" placeholder="10-digit mobile number"/></label>
 <label>Password<input name="password" type="password" required minLength={12} maxLength={128} placeholder="At least 12 characters" autoComplete={create?'new-password':'current-password'}/></label>
 {q.error&&<p role="alert">{q.error==='service'?'Service unavailable. Please try again.':'Check your details or try again in 10 minutes.'}</p>}
 <button>{create?'Create account':'Sign in'}</button></form>
 <a href={create?'/':'/?new=1'}>{create?'Already registered? Sign in':'New here? Create an account'}</a><br/><a href="/help">Help and privacy</a></>
}
