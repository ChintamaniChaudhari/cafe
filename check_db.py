import asyncio
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy import text

DATABASE_URL = "postgresql+psycopg://cafeos_admin:cafeos_secure_password@localhost:5432/cafeos_dev"
engine = create_async_engine(DATABASE_URL)

async def main():
    async with engine.connect() as conn:
        res = await conn.execute(text('SELECT id, name FROM tenant'))
        tenants = res.fetchall()
        print('TENANTS:', tenants)
        
        for t in tenants:
            tid = t[0]
            cat_res = await conn.execute(text(f"SELECT count(*) FROM menucategory WHERE tenant_id = '{tid}'"))
            item_res = await conn.execute(text(f"SELECT count(*) FROM menuitem WHERE category_id IN (SELECT id FROM menucategory WHERE tenant_id = '{tid}')"))
            print(f"Tenant {t[1]} ({tid}): {cat_res.scalar()} categories, {item_res.scalar()} items")

if __name__ == "__main__":
    import sys
    if sys.platform == 'win32':
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    asyncio.run(main())
