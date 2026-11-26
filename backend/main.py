import random
import time
from threading import RLock
from typing import Any, List, Literal, Optional
from uuid import uuid4
from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from pathlib import Path
from .engine import Cache

app = FastAPI(title="CampusCache", version="1.0.0")
lock = RLock()
sessions = {}

class Config(BaseModel):
    capacity: int = Field(default=8, ge=0, le=200, strict=True)

class Operation(BaseModel):
    op: Literal['GET', 'PUT', 'STATE']
    key: Optional[str] = Field(default=None, min_length=1, max_length=100)
    value: Any = None

class Batch(BaseModel):
    operations: List[Operation] = Field(min_length=1, max_length=12000)

class Workload(BaseModel):
    pattern: Literal['Sequential Access', 'Random Access', 'Frequently Accessed Files', 'Repeated Hot Files', 'Cyclic Access']
    count: int = Field(default=100, ge=1, le=12000)
    seed: int = 42
    capacity: int = Field(default=8, ge=0, le=200)

class Compare(Batch):
    capacity: int = Field(default=8, ge=0, le=200)

class Session:
    def __init__(self, capacity):
        self.cache = Cache(capacity)
        self.history, self.timeline, self.evictions = [], [], []
        self.updated = time.monotonic()

    def run(self, operation):
        c = self.cache
        # Candidate collection belongs to the O(n) explanation layer, not the cache engine.
        candidates = c.snapshot() if operation.op == 'PUT' and operation.key not in c.nodes and c.capacity and len(c.nodes) == c.capacity else None
        event = c.execute(operation.op, operation.key, operation.value)
        if event['evicted']:
            victim = event['evicted']
            ties = [n for n in candidates if n['frequency'] == victim['frequency']]
            event['explanation'] = {
                'candidates': candidates, 'tie': len(ties) > 1,
                'reason': f"{victim['key']} had the lowest frequency ({victim['frequency']}). " +
                (f"Among {len(ties)} tied files, it was accessed earliest (order {victim['recency']}); LRU breaks the tie." if len(ties) > 1 else "Every other file had a higher access frequency." if len(candidates) > 1 else "It was the only file in the full cache.")}
            self.evictions.append(event)
            if len(self.evictions) > 40:
                # Keep the full reasoning in history, but only retain 40 candidate sets.
                older = self.evictions.pop(0)
                older['explanation']['candidates'] = []
        self.history.append(event)
        self.timeline.append(dict(c.metrics(), number=c.operations))
        self.updated = time.monotonic()
        return event

    def state(self):
        stride = max(1, len(self.timeline) // 150)
        timeline = self.timeline[::stride]
        if self.timeline and (not timeline or timeline[-1] != self.timeline[-1]):
            timeline.append(self.timeline[-1])
        return {'metrics': self.cache.metrics(), 'items': self.cache.snapshot(), 'buckets': self.cache.structure(),
                'min_frequency': self.cache.min_frequency, 'history': self.history[-200:],
                'timeline': timeline, 'evictions': self.evictions[-40:]}

def get_session(sid):
    if sid not in sessions:
        raise HTTPException(404, 'Session expired. Initialise a new simulation.')
    return sessions[sid]

def validate_ops(ops):
    for op in ops:
        if op.op != 'STATE' and (not op.key or not op.key.strip()):
            raise HTTPException(422, 'GET and PUT require a non-empty key.')
        if op.op == 'PUT' and (not isinstance(op.value, (str, int, float, bool)) or isinstance(op.value, str) and len(op.value) > 1000):
            raise HTTPException(422, 'PUT requires a string (up to 1000 characters), number, or boolean value.')

@app.get('/api/health')
def health():
    return {'status': 'online', 'engine': 'LFU + LRU', 'version': '1.0.0'}

@app.post('/api/sessions')
def create(config: Config):
    with lock:
        # Bound memory for this single-process, local demonstration service.
        if len(sessions) >= 32:
            oldest = min(sessions, key=lambda k: sessions[k].updated)
            del sessions[oldest]
        sid = str(uuid4())
        sessions[sid] = Session(config.capacity)
        return {'id': sid, **sessions[sid].state()}

@app.get('/api/sessions/{sid}')
def state(sid: str):
    with lock:
        return get_session(sid).state()

@app.post('/api/sessions/{sid}/reset')
def reset(sid: str, config: Config):
    with lock:
        get_session(sid)
        sessions[sid] = Session(config.capacity)
        return sessions[sid].state()

@app.post('/api/sessions/{sid}/operations')
def operate(sid: str, batch: Batch):
    validate_ops(batch.operations)
    with lock:
        session = get_session(sid)
        if session.cache.operations + len(batch.operations) > 12000:
            raise HTTPException(409, 'This simulation reached the 12,000 operation limit. Reset to continue.')
        for op in batch.operations:
            session.run(op)
        return session.state()

@app.get('/api/sessions/{sid}/history')
def history(sid: str, op: Optional[str] = None, q: str = '', offset: int = 0, limit: int = 100):
    with lock:
        s = get_session(sid)
        rows = [e for e in s.history if (not op or e['op'] == op) and q.lower() in (e['key'] or '').lower()]
        return {'total': len(rows), 'events': list(reversed(rows))[max(0, offset):max(0, offset) + min(200, max(1, limit))]}

@app.post('/api/workloads')
def workload(config: Workload):
    rng = random.Random(config.seed)
    width = max(4, config.capacity * 2)
    ops = []
    for i in range(config.count):
        if config.pattern == 'Sequential Access':
            k = i // 2
        elif config.pattern == 'Cyclic Access':
            k = (i // 2) % width
        elif config.pattern == 'Random Access':
            k = rng.randrange(width)
        elif config.pattern == 'Frequently Accessed Files':
            k = rng.randrange(max(1, config.capacity // 2)) if rng.random() < .8 else rng.randrange(width)
        else:
            k = i % max(1, min(3, config.capacity)) if i % 10 < 8 else rng.randrange(width)
        key = f'FILE_{k + 1:03d}'
        op = 'PUT' if i < min(config.capacity, 8) or (i % 2 == 0 if config.pattern in ('Sequential Access', 'Cyclic Access') else rng.random() < .3) else 'GET'
        ops.append({'op': op, 'key': key, **({'value': (k + 1) * 100} if op == 'PUT' else {})})
    return {'operations': ops}

@app.post('/api/compare')
def compare(config: Compare):
    validate_ops(config.operations)
    results = []
    for policy in ('FIFO', 'LRU', 'LFU'):
        cache = Cache(config.capacity, policy)
        timeline = []
        stride = max(1, len(config.operations) // 100)
        for i, op in enumerate(config.operations):
            cache.execute(op.op, op.key, op.value)
            if i % stride == 0 or i == len(config.operations) - 1:
                timeline.append({'number': i + 1, 'hit_ratio': cache.metrics()['hit_ratio']})
        results.append({'policy': policy, **cache.metrics(), 'timeline': timeline})
    return {'results': results}

from .activities import router as activities_router
app.include_router(activities_router)

# A production build is served by the same Python process; no CORS configuration needed.
build = Path(__file__).resolve().parent.parent / 'frontend' / 'dist'
if build.exists():
    app.mount('/', StaticFiles(directory=build, html=True), name='frontend')
