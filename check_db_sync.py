import psycopg
conn = psycopg.connect("postgresql://cafeos_admin:cafeos_secure_password@localhost:5432/cafeos_dev")
cur = conn.cursor()
cur.execute("SELECT id, name FROM tenants")
tenants = cur.fetchall()
print("TENANTS:", tenants)
for t in tenants:
    tid = t[0]
    cur.execute("SELECT count(*) FROM menu_categories WHERE tenant_id = %s", (tid,))
    cats = cur.fetchone()[0]
    cur.execute("SELECT count(*) FROM menu_items WHERE category_id IN (SELECT id FROM menu_categories WHERE tenant_id = %s) AND is_deleted = false", (tid,))
    items = cur.fetchone()[0]
    print(f"Tenant {t[1]} ({tid}): {cats} categories, {items} items")
