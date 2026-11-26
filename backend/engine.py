"""Independent O(1)-average cache policies. Observation is deliberately separate."""
from dataclasses import dataclass
from typing import Any, Optional


@dataclass(eq=False)
class Node:
    key: str = ""
    value: Any = None
    frequency: int = 1
    recency: int = 0
    prev: Optional['Node'] = None
    next: Optional['Node'] = None


class LinkedList:
    """Sentinel-based doubly linked list; head is LRU / first inserted."""
    def __init__(self):
        self.head, self.tail = Node(), Node()
        self.head.next, self.tail.prev = self.tail, self.head
        self.size = 0

    def append(self, node):
        node.prev, node.next = self.tail.prev, self.tail
        self.tail.prev.next = node
        self.tail.prev = node
        self.size += 1

    def remove(self, node):
        node.prev.next, node.next.prev = node.next, node.prev
        node.prev = node.next = None
        self.size -= 1

    def pop(self):
        node = self.head.next
        self.remove(node)
        return node

    def __iter__(self):
        node = self.head.next
        while node is not self.tail:
            yield node
            node = node.next


def record(node):
    return {"key": node.key, "value": node.value, "frequency": node.frequency, "recency": node.recency}


class Cache:
    def __init__(self, capacity=8, policy="LFU"):
        if not isinstance(capacity, int) or not 0 <= capacity <= 200:
            raise ValueError("Capacity must be an integer between 0 and 200")
        if policy not in ("LFU", "LRU", "FIFO"):
            raise ValueError("Unknown policy")
        self.capacity, self.policy = capacity, policy
        self.nodes, self.buckets = {}, {}
        self.order = LinkedList()
        self.min_frequency, self.clock = 0, 0
        self.hits = self.misses = self.evictions = self.operations = 0

    def _touch(self, node):
        if self.policy == "LFU":
            old = self.buckets[node.frequency]
            old.remove(node)
            if not old.size:
                del self.buckets[node.frequency]
                if self.min_frequency == node.frequency:
                    self.min_frequency += 1
            node.frequency += 1
            self.buckets.setdefault(node.frequency, LinkedList()).append(node)
        else:
            node.frequency += 1
            if self.policy == "LRU":
                self.order.remove(node)
                self.order.append(node)
        node.recency = self.clock

    def victim(self):
        if not self.nodes:
            return None
        return (self.buckets[self.min_frequency] if self.policy == "LFU" else self.order).head.next

    def execute(self, op, key=None, value=None):
        if op not in ("GET", "PUT", "STATE"):
            raise ValueError("Unsupported operation")
        self.operations += 1
        result = {"number": self.operations, "op": op, "key": key, "hit": None, "evicted": None}
        if op == "STATE":
            result.update(result="Snapshot", value=self.snapshot())
            return result
        self.clock += 1
        node = self.nodes.get(key)
        if op == "GET":
            if node:
                self.hits += 1
                self._touch(node)
                result.update(hit=True, result="Hit", value=node.value, node=record(node))
            else:
                self.misses += 1
                result.update(hit=False, result="Miss", value=None)
            return result
        if node:
            node.value = value
            self._touch(node)
            result.update(result="Updated", value=value, node=record(node))
            return result
        if not self.capacity:
            result.update(result="Bypassed · zero capacity", value=value)
            return result
        if len(self.nodes) == self.capacity:
            victim = self.victim()
            result["evicted"] = record(victim)
            if self.policy == "LFU":
                bucket = self.buckets[victim.frequency]
                bucket.remove(victim)
                if not bucket.size:
                    del self.buckets[victim.frequency]
            else:
                self.order.remove(victim)
            del self.nodes[victim.key]
            self.evictions += 1
        node = Node(key, value, 1, self.clock)
        self.nodes[key] = node
        if self.policy == "LFU":
            self.buckets.setdefault(1, LinkedList()).append(node)
            self.min_frequency = 1
        else:
            self.order.append(node)
        result.update(result="Inserted", value=value, node=record(node))
        return result

    def snapshot(self):
        return [record(n) for n in self.nodes.values()]

    def metrics(self):
        reads = self.hits + self.misses
        return {"capacity": self.capacity, "size": len(self.nodes), "hits": self.hits, "misses": self.misses,
                "hit_ratio": round(100 * self.hits / reads, 2) if reads else 0,
                "evictions": self.evictions, "operations": self.operations}

    def structure(self):
        if self.policy == "LFU":
            return {str(f): [n.key for n in bucket] for f, bucket in sorted(self.buckets.items())}
        return {"order": [n.key for n in self.order]}
