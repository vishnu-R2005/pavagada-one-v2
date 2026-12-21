export async function catalog(db,{q='',category='',shop=''}={}){
  const [groups,stores,items]=await db.batch([
    'SELECT id,name FROM categories ORDER BY name COLLATE NOCASE',
    {sql:`SELECT s.id,s.name FROM shops s WHERE s.approved=1 AND NOT EXISTS(SELECT 1 FROM settings WHERE key='closed:'||s.id)
      AND ((?='' AND instr(lower(s.name),lower(?))>0) OR EXISTS (
        SELECT 1 FROM products p WHERE p.shop_id=s.id AND (?='' OR p.category_id=?)
        AND (instr(lower(p.name),lower(?))>0 OR instr(lower(s.name),lower(?))>0)))
      ORDER BY s.name COLLATE NOCASE`,args:[category,q,category,category,q,q]},
    {sql:`SELECT (SELECT revision FROM product_photos WHERE product_id=p.id) photo,p.id,p.name,p.price_paise,p.stock,s.name AS store,s.id AS shop_id,c.name AS category
      FROM products p JOIN shops s ON s.id=p.shop_id LEFT JOIN categories c ON c.id=p.category_id
      WHERE s.approved=1 AND NOT EXISTS(SELECT 1 FROM settings WHERE key='closed:'||s.id) AND (?='' OR s.id=?) AND (?='' OR p.category_id=?)
      AND (instr(lower(p.name),lower(?))>0 OR instr(lower(s.name),lower(?))>0)
      ORDER BY p.stock>0 DESC,p.name COLLATE NOCASE,p.id`,args:[shop,shop,category,category,q,q]}
  ],'read');
  return {groups:groups.rows,stores:stores.rows,items:items.rows};
}
