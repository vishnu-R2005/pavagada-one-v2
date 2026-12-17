import "./globals.css";
export const metadata={title:"Pavagada One",robots:{index:false}};
export default function Layout({children}:{children:React.ReactNode}){
 return <html lang="en"><body><main>
 <aside><a href="/" className="brand"><span>1</span> Pavagada One</a>
 <div className="story"><small>PAVAGADA • KARNATAKA</small><h2>Your town.<br/>Your shops.</h2><p>From the shops you know to your doorstep.</p></div>
 <svg viewBox="0 0 400 156" aria-hidden="true"><circle cx="293" cy="68" r="52" fill="#ffbd45"/><path fill="#31816a" d="M0 114L70 89 140 80 213 44 245 55 330 120 400 90V156H0Z"/><path fill="#123e38" d="M0 77L85 100 144 71 195 59V34H205V42H222V34H232V60L300 94 400 116V156H0Z"/><path fill="#fff5d8" d="M41 156V95H154V156H133V118H110V156Z"/><path fill="#ff865b" d="M20 101L40 70H156L175 101Z"/><path fill="#ffedcb" d="M50 101L62 70H79L75 101ZM105 101L102 70H121L131 101Z"/><path fill="#12453f" d="M54 115h42v29H54z"/></svg></aside>
 <section>{children}</section></main></body></html>
}
