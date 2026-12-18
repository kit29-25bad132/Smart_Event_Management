"""Validate fresh/upgrade migrations using newly created local databases only.

Run with DATABASE_URL pointing to an empty phase6_* disposable database.
Set PHASE6_UPGRADE=1 to seed the baseline with a retained legacy vector.
"""
import os
from uuid import uuid4

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url

url = make_url(os.environ['DATABASE_URL'])
if url.host not in {'127.0.0.1', 'host.docker.internal'} or url.port != 5434 or not url.database.startswith('phase6_'):
    raise SystemExit('Only a new local phase6_* database on port 5434 is permitted')
engine = create_engine(url)
with engine.connect() as db:
    assert not db.scalar(text("SELECT count(*) FROM information_schema.tables WHERE table_schema='public'")), 'Database must be empty'
config = Config('alembic.ini')
if os.getenv('PHASE6_UPGRADE') == '1':
    command.upgrade(config, '0004_avatar_text')
    user_id, document_id, chunk_id = uuid4(), uuid4(), uuid4()
    with engine.begin() as db:
        db.execute(text("INSERT INTO users (id,email,password_hash,role,is_active,created_at,updated_at) VALUES (:id,'migration@phase6.example','unused','ADMIN',true,now(),now())"), {'id': user_id})
        db.execute(text("INSERT INTO knowledge_documents (id,source,title,version,mime_type,content_hash,content,status,is_active,uploaded_by,created_at,updated_at) VALUES (:id,'migration-test','Migration test',1,'text/plain',:hash,'Preserved content','ACTIVE',true,:user,now(),now())"), {'id': document_id, 'user': user_id, 'hash': '0'*64})
        db.execute(text("INSERT INTO knowledge_chunks (id,document_id,chunk_index,content,embedding) VALUES (:id,:doc,0,'Preserved content',CAST(:vector AS vector))"), {'id': chunk_id, 'doc': document_id, 'vector': str([1.0] + [0.0]*1535)})
command.upgrade(config, 'head')
with engine.connect() as db:
    assert db.scalar(text('SELECT version_num FROM alembic_version')) == '0005_ollama_vectors'
    assert db.scalar(text("SELECT extversion FROM pg_extension WHERE extname='vector'"))
    if os.getenv('PHASE6_UPGRADE') == '1':
        row = db.execute(text('SELECT vector_dims(embedding), embedding::text, embedding_ollama, content FROM knowledge_chunks WHERE id=:id'), {'id': chunk_id}).one()
        assert row[0] == 1536 and row[1].startswith('[1,0,') and row[2] is None and row[3] == 'Preserved content'
print('PASS: migration head, pgvector, and legacy preservation' if os.getenv('PHASE6_UPGRADE') == '1' else 'PASS: fresh migration and pgvector')
