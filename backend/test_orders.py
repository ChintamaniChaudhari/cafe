import asyncio
from app.core.database import get_db
from sqlalchemy import text

async def run():
    db_gen = get_db()
    db = await anext(db_gen)
    try:
        res = await db.execute(text('SELECT created_at FROM orders'))
        print(res.all())
    except Exception as e:
        print("ERROR:", e)

import sys
if sys.platform == 'win32':
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
asyncio.run(run())
