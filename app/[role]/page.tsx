import {currentRole} from '../session';
import {signOut} from '../actions';
import {redirect,notFound} from 'next/navigation';
export default async function Account({params}:{params:Promise<{role:string}>}){
 const role=await currentRole();
 if(!role)redirect('/');
 if(role!==(await params).role||!['customer','merchant','rider','admin'].includes(role))notFound();
 return <><small>PAVAGADA ONE</small><h1 className="capitalize">{role} account</h1>
 <p>You’re signed in. Ordering is closed during testing.</p>
 <form action={signOut}><button>Sign out</button></form></>
}
