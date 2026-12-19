export const dynamic="force-dynamic";
export default function Help(){
 const contact=process.env.PUBLIC_SUPPORT_CONTACT;
 return <><small>PAVAGADA ONE</small><h1>Help and privacy</h1>
 <p>Choose one shop per cash order. Review your area, delivery charge and total before placing it. You can cancel a pending order before the shop accepts it. Check Orders before retrying a payment or order.</p>
 <h2 style={{fontSize:22}}>Your information</h2>
 <p>We use your mobile number for account access. We store addresses, purchase history, delivery records and cash confirmations to fulfil orders and reconcile payments. The assigned rider sees the delivery address. Shop contact details are shared for pickup. Admins review accounts, orders and settlements.</p>
 <p>A session cookie keeps you signed in for up to one day. Use Notifications and account to sign out everywhere. You can remove saved addresses in the cart. This leaves past order records intact.</p>
 <h2 style={{fontSize:22}}>Support</h2>
 <p>{contact?'For order issues, account recovery or privacy requests, contact '+contact+'. Include the order number if relevant.':'Pilot support is not configured. Please do not place live orders.'} Never share passwords or one-time codes.</p>
 <a href="/">Return to Pavagada One</a></>;
}
