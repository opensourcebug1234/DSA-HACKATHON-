from fastapi.testclient import TestClient
from .main import app

client = TestClient(app)


def test_campus_read_through_and_modeled_costs():
    state = client.post('/api/activities/campus', json={'capacity': 3, 'count': 36}).json()
    sid = state['id']
    for index in range(36):
        state = client.post(f'/api/activities/campus/{sid}/step', json={'index': index}).json()
        assert state['index'] == index + 1
        assert state['metrics']['hits'] + state['metrics']['misses'] == index + 1
    m = state['metrics']
    assert m['hits'] > 0
    assert state['modeled_ms'] == m['hits'] * 15 + m['misses'] * 195
    assert state['saved_ms'] == m['hits'] * 180
    assert m['operations'] == 36 + m['misses']
    assert client.post(f'/api/activities/campus/{sid}/step', json={'index':36}).status_code == 409


def test_zero_capacity_and_duplicate_request_protection():
    state = client.post('/api/activities/campus', json={'capacity': 0, 'count': 3}).json()
    path = f"/api/activities/campus/{state['id']}/step"
    first = client.post(path, json={'index':0}).json()
    assert not first['items'] and first['events'][0]['cached'] is False
    assert client.post(path, json={'index':0}).status_code == 409
    second = client.post(path, json={'index':1}).json()
    assert second['metrics']['misses'] == 2


def test_all_game_rounds_and_scoring():
    state = client.post('/api/activities/game', json={}).json()
    path = f"/api/activities/game/{state['id']}"
    for n in range(1, 11):
        expected = min(state['items'], key=lambda x:(x['frequency'],x['recency']))
        state = client.post(path+'/guess', json={'key':expected['key'], 'round':n}).json()
        assert state['feedback']['correct'] is True
        assert state['feedback']['expected'] == expected['key']
        assert state['correct'] == n
        assert client.post(path+'/guess', json={'key':expected['key'],'round':n}).status_code == 409
        if n < 10:
            state = client.post(path+'/next', json={}).json()
    assert state['complete'] is True and state['score'] == 1700
    assert client.post(path+'/next', json={}).status_code == 409


def test_wrong_choice_and_lru_teaching():
    state = client.post('/api/activities/game', json={}).json()
    path = f"/api/activities/game/{state['id']}"
    assert client.post(path+'/next', json={}).status_code == 409
    assert client.post(path+'/guess', json={'key':'absent','round':1}).status_code == 422
    state = client.post(path+'/guess', json={'key':'Maths.pdf','round':1}).json()
    assert state['feedback']['expected'] == 'DSA.pdf'
    assert 'LRU breaks the tie' in state['feedback']['reason']
    assert state['score'] == 0 and state['streak'] == 0
    assert 'DSA.pdf' not in [i['key'] for i in state['items']]
    assert state['incoming'] in [i['key'] for i in state['items']]
