from fastapi.testclient import TestClient
from .main import app

client = TestClient(app)

def test_session_trace_history_and_validation():
    response = client.post('/api/sessions', json={'capacity': 2})
    assert response.status_code == 200
    sid = response.json()['id']
    url = f'/api/sessions/{sid}'
    ops = [{'op': 'PUT', 'key': k, 'value': 1} for k in 'ABC']
    state = client.post(url + '/operations', json={'operations': ops}).json()
    assert state['metrics']['evictions'] == 1
    assert state['evictions'][0]['evicted']['key'] == 'A'
    assert state['evictions'][0]['explanation']['tie'] is True
    assert len(state['evictions'][0]['explanation']['candidates']) == 2
    assert client.get(url + '/history?op=PUT&q=B').json()['total'] == 1
    assert client.post(url + '/operations', json={'operations': [{'op': 'GET'}]}).status_code == 422
    assert client.get(url).json()['metrics']['operations'] == 3
    assert client.post(url + '/reset', json={'capacity': 0}).json()['metrics']['size'] == 0
    assert client.post('/api/sessions', json={'capacity': 201}).status_code == 422


def test_workloads_and_comparison():
    for pattern in ['Sequential Access', 'Random Access', 'Frequently Accessed Files', 'Repeated Hot Files', 'Cyclic Access']:
        data = {'pattern': pattern, 'count': 12000, 'capacity': 200}
        ops = client.post('/api/workloads', json=data).json()['operations']
        assert len(ops) == 12000
        assert ops == client.post('/api/workloads', json=data).json()['operations']
        results = client.post('/api/compare', json={'capacity': 200, 'operations': ops}).json()['results']
        assert len(results) == 3
        assert all(r['operations'] == 12000 for r in results)
        assert all(r['hits'] + r['misses'] == sum(o['op'] == 'GET' for o in ops) for r in results)


def test_full_session_limit_and_bounded_eviction_candidates():
    sid = client.post('/api/sessions', json={'capacity': 200}).json()['id']
    url = f'/api/sessions/{sid}'
    ops = [{'op': 'PUT', 'key': str(i), 'value': i} for i in range(12000)]
    response = client.post(url + '/operations', json={'operations': ops})
    assert response.status_code == 200
    state = response.json()
    assert state['metrics']['operations'] == 12000
    assert state['metrics']['evictions'] == 11800
    assert len(state['items']) == 200
    assert len(state['evictions']) == 40
    assert len(state['history']) == 200
    assert client.get(url + '/history?offset=11999').json()['events'][0]['number'] == 1
    assert client.post(url + '/operations', json={'operations': [{'op': 'STATE'}]}).status_code == 409
    assert client.get(url).json()['metrics']['operations'] == 12000
