"""Campus traffic and prediction game, both backed by the production cache engine."""
import random
from threading import RLock
from typing import Literal
from uuid import uuid4
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from .engine import Cache, record

router = APIRouter(prefix='/api/activities')
lock = RLock()
runs, games = {}, {}
FILES = ['DSA.pdf', 'OS-notes.pdf', 'Maths.pdf', 'Networks.pdf', 'Lab-code.zip',
         'Physics.pdf', 'DBMS.pdf', 'Project.zip', 'Slides.pdf', 'Timetable.pdf',
         'AI-notes.pdf', 'Exam-guide.pdf', 'Reading.pdf']

class CampusConfig(BaseModel):
    scenario: Literal['Exam week', 'Library rush', 'Project deadline'] = 'Exam week'
    capacity: int = Field(default=3, ge=0, le=12, strict=True)
    count: int = Field(default=36, ge=1, le=120)
    seed: int = 42

class GameConfig(BaseModel):
    seed: int = 42

class Guess(BaseModel):
    key: str = Field(min_length=1, max_length=100)
    round: int = Field(ge=1, le=10)

class Step(BaseModel):
    index: int = Field(ge=0)


def keep(store, value):
    if len(store) >= 32:
        del store[next(iter(store))]
    sid = str(uuid4())
    store[sid] = value
    return sid


def get(store, sid):
    if sid not in store:
        raise HTTPException(404, 'Activity expired. Start a new activity.')
    return store[sid]


def explanation(candidates, victim):
    ties = [n for n in candidates if n['frequency'] == victim['frequency']]
    reason = f"{victim['key']} has the lowest frequency ({victim['frequency']}). "
    return reason + (f"{len(ties)} files tie, and its access order {victim['recency']} is the oldest; LRU breaks the tie." if len(ties) > 1 else 'All other resident files have higher frequencies.')


def campus_state(sid, run):
    c = run['cache']
    index = run['index']
    return {'id': sid, 'scenario': run['config'].scenario, 'index': index, 'total': len(run['requests']),
            'next': run['requests'][index] if index < len(run['requests']) else None,
            'items': c.snapshot(), 'metrics': c.metrics(), 'events': run['events'][-12:],
            'modeled_ms': run['modeled_ms'], 'saved_ms': c.hits * 180,
            'average_ms': round(run['modeled_ms'] / index, 1) if index else 0}


@router.post('/campus')
def new_campus(config: CampusConfig):
    rng = random.Random(config.seed)
    requests = []
    for i in range(config.count):
        if config.scenario == 'Library rush':
            key = FILES[i % 10]
        elif config.scenario == 'Project deadline':
            hot = FILES[:3] if i < config.count // 2 else FILES[4:7]
            key = rng.choice(hot if rng.random() < .85 else FILES[:10])
        else:
            key = rng.choice(FILES[:3] if rng.random() < .8 else FILES[:10])
        requests.append({'key': key, 'student': ['Asha', 'Ravi', 'Maya', 'Arjun'][i % 4],
                         'building': ['Library', 'CS lab', 'Hostel', 'Lecture hall'][i % 4]})
    run = {'config': config, 'cache': Cache(config.capacity), 'requests': requests,
           'index': 0, 'events': [], 'modeled_ms': 0}
    with lock:
        sid = keep(runs, run)
        return campus_state(sid, run)


@router.post('/campus/{sid}/step')
def campus_step(sid: str, step: Step):
    with lock:
        run = get(runs, sid)
        if step.index != run['index']:
            raise HTTPException(409, 'Request already processed. Restart this simulation.')
        if run['index'] >= len(run['requests']):
            raise HTTPException(409, 'All campus requests have completed.')
        request = run['requests'][run['index']]
        cache = run['cache']
        result = cache.execute('GET', request['key'])
        evicted, reason = None, None
        if not result['hit']:
            candidates = cache.snapshot()
            # Explicit read-through loader; the core GET itself never inserts.
            put = cache.execute('PUT', request['key'], 'Campus file: ' + request['key'])
            evicted = put['evicted']
            if evicted:
                reason = explanation(candidates, evicted)
        latency = 15 if result['hit'] else 195
        run['modeled_ms'] += latency
        run['index'] += 1
        run['events'].append({**request, 'number': run['index'], 'hit': result['hit'],
                              'latency': latency, 'evicted': evicted, 'reason': reason,
                              'cached': request['key'] in cache.nodes})
        return campus_state(sid, run)


def prepare_round(game):
    cache = game['cache']
    accesses = []
    # The first round deliberately teaches an LRU tie; later rounds mix both cases.
    if game['round'] > 1:
        keys = list(cache.nodes)
        for _ in range(game['rng'].randrange(1, 5)):
            key = game['rng'].choice(keys)
            cache.execute('GET', key)
            accesses.append(key)
    game['accesses'] = accesses


def game_state(sid, game):
    return {'id': sid, 'round': game['round'], 'total': 10,
            'score': game['score'], 'correct': game['correct'], 'streak': game['streak'],
            'complete': game['complete'], 'items': game['cache'].snapshot(),
            'incoming': FILES[game['round'] + 2], 'accesses': game['accesses'],
            'feedback': game['feedback']}


@router.post('/game')
def new_game(config: GameConfig):
    cache = Cache(3)
    for key in FILES[:3]:
        cache.execute('PUT', key, key)
    game = {'cache': cache, 'rng': random.Random(config.seed), 'round': 1,
            'score': 0, 'correct': 0, 'streak': 0, 'complete': False, 'feedback': None}
    prepare_round(game)
    with lock:
        sid = keep(games, game)
        return game_state(sid, game)


@router.post('/game/{sid}/guess')
def guess(sid: str, choice: Guess):
    with lock:
        game = get(games, sid)
        if game['feedback'] or game['complete'] or choice.round != game['round']:
            raise HTTPException(409, 'This round has already been answered or changed.')
        cache = game['cache']
        if choice.key not in cache.nodes:
            raise HTTPException(422, 'Choose one of the resident files.')
        candidates = cache.snapshot()
        victim = record(cache.victim())
        correct = choice.key == victim['key']
        game['streak'] = game['streak'] + 1 if correct else 0
        points = 100 + 20 * min(5, game['streak'] - 1) if correct else 0
        game['score'] += points
        game['correct'] += int(correct)
        incoming = FILES[game['round'] + 2]
        cache.execute('PUT', incoming, incoming)
        game['feedback'] = {'correct': correct, 'chosen': choice.key, 'expected': victim['key'],
                            'points': points, 'reason': explanation(candidates, victim), 'candidates': candidates}
        game['complete'] = game['round'] == 10
        return game_state(sid, game)


@router.post('/game/{sid}/next')
def next_round(sid: str):
    with lock:
        game = get(games, sid)
        if not game['feedback'] or game['complete']:
            raise HTTPException(409, 'Answer the current round first, or start a new game.')
        game['round'] += 1
        game['feedback'] = None
        prepare_round(game)
        return game_state(sid, game)
