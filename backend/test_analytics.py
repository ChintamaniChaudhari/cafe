import asyncio
from app.core.database import get_db
from app.modules.admin.router import get_analytics

async def run():
    db_gen = get_db()
    db = await anext(db_gen)
    try:
        res = await get_analytics('this_week', db)
        print(res)
    except Exception as e:
        print("ERROR:", e)
    finally:
        pass # The dependency generator handles closing the session in production, but here we can just let it exit

asyncio.run(run())
