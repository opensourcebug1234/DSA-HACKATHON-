import random
import pytest
from .engine import Cache


def test_insert_get_update_and_missing():
    c = Cache(2)
    assert c.execute('PUT', 'A', 10)['result'] == 'Inserted'
    assert c.nodes['A'].frequency == 1
    assert c.execute('GET', 'A')['value'] == 10
    assert c.nodes['A'].frequency == 2
    assert c.execute('GET', 'missing')['hit'] is False
    assert 'missing' not in c.nodes
    c.execute('PUT', 'A', 20)
    assert (c.nodes['A'].value, c.nodes['A'].frequency) == (20, 3)
    assert (c.hits, c.misses) == (1, 1)


def test_lfu_and_lru_tie_breaking():
    c = Cache(3)
    for k in 'ABC': c.execute('PUT', k, k)
    for k in 'AAB': c.execute('GET', k)
    assert c.execute('PUT', 'D', 4)['evicted']['key'] == 'C'
    c.execute('GET', 'D')
    assert c.execute('PUT', 'E', 5)['evicted']['key'] == 'B'
    assert c.structure() == {'1': ['E'], '2': ['D'], '3': ['A']}


def test_state_does_not_touch_metadata():
    c = Cache(2)
    c.execute('PUT', 'A', 1)
    before = c.snapshot(), c.clock, c.structure(), c.min_frequency
    c.execute('STATE')
    assert (c.snapshot(), c.clock, c.structure(), c.min_frequency) == before


@pytest.mark.parametrize('policy', ['LFU', 'LRU', 'FIFO'])
def test_zero_and_single_capacity(policy):
    zero = Cache(0, policy)
    for _ in range(5):
        zero.execute('PUT', 'A', 1)
        assert zero.execute('GET', 'A')['hit'] is False
    assert not zero.nodes and zero.evictions == 0
    c = Cache(1, policy)
    c.execute('PUT', 'A', 1)
    for _ in range(100): c.execute('GET', 'A')
    assert c.nodes['A'].frequency == 101
    assert c.execute('PUT', 'B', 2)['evicted']['key'] == 'A'


def test_fifo_ignores_access_and_updates_but_lru_does_not():
    for policy, expected in [('FIFO', 'A'), ('LRU', 'B')]:
        c = Cache(2, policy)
        c.execute('PUT', 'A', 1)
        c.execute('PUT', 'B', 2)
        c.execute('PUT', 'A', 3)
        assert c.execute('PUT', 'C', 4)['evicted']['key'] == expected


@pytest.mark.parametrize('policy', ['LFU', 'LRU', 'FIFO'])
def test_against_independent_reference_for_12000_operations(policy):
    rng = random.Random(71)
    c = Cache(200, policy)
    ref = {}
    clock = 0
    for _ in range(12000):
        clock += 1
        key = str(rng.randrange(350))
        op = rng.choice(['GET', 'PUT', 'PUT'])
        value = rng.randrange(10000)
        expected_victim = None
        if key in ref:
            ref[key]['freq'] += 1
            ref[key]['recency'] = clock
            if op == 'PUT': ref[key]['value'] = value
        elif op == 'PUT':
            if len(ref) == 200:
                expected_victim = min(ref, key=lambda k: (ref[k]['freq'], ref[k]['recency']) if policy == 'LFU' else ref[k]['recency'] if policy == 'LRU' else ref[k]['insert'])
                del ref[expected_victim]
            ref[key] = dict(freq=1, recency=clock, insert=clock, value=value)
        result = c.execute(op, key, value)
        assert (result['evicted']['key'] if result['evicted'] else None) == expected_victim
        assert set(c.nodes) == set(ref)
        for k, node in c.nodes.items():
            assert (node.frequency, node.recency, node.value) == (ref[k]['freq'], ref[k]['recency'], ref[k]['value'])
        if policy == 'LFU' and ref:
            assert c.min_frequency == min(x['freq'] for x in ref.values())
            assert sum(b.size for b in c.buckets.values()) == len(ref)
