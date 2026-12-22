"""Points, directions and curves along a road's centre line."""
import math


def at(line, d):
    return tuple(line.interpolate(max(0, min(d, line.length))).coords[0])


def unit(p, q):
    size = max(.001, math.dist(p, q))
    return (q[0] - p[0])/size, (q[1] - p[1])/size


def tangent(line, d):
    return unit(at(line, d-3), at(line, d+3))


def shift(p, v, distance):
    return tuple(a + b*distance for a,b in zip(p, v))


def ease(t):
    t = max(0, min(t, 1))
    return t*t*(3 - 2*t)


def curve(p, a, b, q, n=14):
    def sample(t):
        u = 1 - t
        return tuple(u**3*i + 3*t*u*u*j + 3*t*t*u*k + t**3*l for i,j,k,l in zip(p,a,b,q))
    return [sample(i/n) for i in range(n+1)]
