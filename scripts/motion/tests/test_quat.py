import numpy as np

from lib import quat


def rand_q(n, seed=0):
	return quat.normalize(np.random.default_rng(seed).normal(size=(n, 4)))


def test_mul_inverse_is_identity():
	q = rand_q(50)
	np.testing.assert_allclose(np.abs(quat.mul(q, quat.inv(q))), np.tile(quat.IDENTITY, (50, 1)), atol=1e-12)


def test_rotate_matches_axis_rotation():
	q = quat.axis_rotation('z', 90.0)
	np.testing.assert_allclose(quat.rotate(q, np.array([1.0, 0, 0])), [0, 1, 0], atol=1e-12)


def test_slerp_endpoints_and_midpoint():
	a = quat.IDENTITY
	b = quat.axis_rotation('x', 90.0)
	np.testing.assert_allclose(quat.slerp(a, b, 0.0), a, atol=1e-12)
	np.testing.assert_allclose(quat.slerp(a, b, 1.0), b, atol=1e-12)
	np.testing.assert_allclose(quat.angle_between(quat.slerp(a, b, 0.5), a), 45.0, atol=1e-9)


def test_make_continuous_removes_sign_flips():
	angles = np.linspace(0, 170, 60)
	q = quat.axis_rotation('y', angles)
	flipped = q.copy()
	flipped[::3] *= -1
	cont = quat.make_continuous(flipped)
	assert (np.sum(cont[1:] * cont[:-1], axis=-1) > 0).all()
	np.testing.assert_allclose(quat.angle_between(cont, q), 0.0, atol=1e-6)


def test_from_to():
	u = np.array([0.3, -1.0, 0.2])
	v = np.array([1.0, 0.5, 0.0])
	q = quat.from_to(u, v)
	r = quat.rotate(q, u / np.linalg.norm(u))
	np.testing.assert_allclose(r, v / np.linalg.norm(v), atol=1e-12)
