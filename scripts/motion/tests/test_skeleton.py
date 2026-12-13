import numpy as np

from lib import quat, skeleton


def test_fk_identity_is_rest_pose():
	rest = skeleton.DEFAULT_REST
	q = np.tile(quat.IDENTITY, (4, skeleton.N_JOINTS, 1))
	pos, _ = skeleton.fk(q, np.tile(rest[0], (4, 1)), rest)
	np.testing.assert_allclose(pos, np.broadcast_to(rest, pos.shape), atol=1e-12)


def test_smplx_params_roundtrip():
	rest = skeleton.DEFAULT_REST
	rng = np.random.default_rng(1)
	aa = rng.normal(0, 0.4, (5, 22, 3))
	transl = rng.normal(0, 1, (5, 3))
	q, root = skeleton.from_smplx_params(aa[:, 0], aa[:, 1:].reshape(5, 63), transl, rest)
	np.testing.assert_allclose(root, transl + rest[0])
	np.testing.assert_allclose(quat.to_axis_angle(q), aa, atol=1e-9)


def test_global_rotation_keeps_bone_lengths():
	rest = skeleton.DEFAULT_REST
	rng = np.random.default_rng(2)
	q = quat.from_axis_angle(rng.normal(0, 0.5, (3, 22, 3)))
	root = rng.normal(0, 1, (3, 3))
	before, _ = skeleton.fk(q, root, rest)
	q2, root2 = skeleton.apply_global(q, root, quat.axis_rotation('y', 70.0), np.array([1.0, 2.0, 3.0]))
	after, _ = skeleton.fk(q2, root2, rest)
	for i, p in enumerate(skeleton.PARENTS):
		if p < 0:
			continue
		np.testing.assert_allclose(
			np.linalg.norm(after[:, i] - after[:, p], axis=-1),
			np.linalg.norm(before[:, i] - before[:, p], axis=-1), atol=1e-12)
