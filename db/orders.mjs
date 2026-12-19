// Used only inside authenticated write transactions. The state comparison and
// stock update must commit together so two actions cannot release stock twice.
export async function cancelPlaced(tx,order,actor,shop=null){
 const customer=shop===null;
 const result=await tx.execute({
  sql:`UPDATE orders SET status='cancelled' WHERE id=? AND status='placed' AND ${customer?'customer_id=?':'shop_id=? AND EXISTS (SELECT 1 FROM shops WHERE id=orders.shop_id AND owner_id=?)'} RETURNING shop_id`,
  args:customer?[order,actor]:[order,shop,actor]
 });
 if(!result.rows.length)return false;
 await tx.execute({sql:`UPDATE products SET stock=stock+i.quantity FROM order_items i
  WHERE i.order_id=? AND i.shop_id=? AND products.id=i.product_id AND products.shop_id=i.shop_id`,
  args:[order,result.rows[0].shop_id]});
 await tx.execute({sql:'INSERT INTO order_events(order_id,actor_id,event) VALUES(?,?,?)',
  args:[order,actor,customer?'customer_cancelled':'merchant_rejected']});
 return true;
}

// The outer query restricts orders by customer or shop. Do not expose actor IDs.
export const timelineSQL=`(SELECT json_group_array(json_object('event',e.event,'at',e.created_at,'sequence',e.id))
 FROM order_events e WHERE e.order_id=o.id AND e.event NOT IN ('cash_handed_over','cash_received','cash_verified')) timeline`;
