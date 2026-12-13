import type { RequestHandler } from '@sveltejs/kit';
import { Payment } from '#models/Payment.ts';
import { PaymentSplit } from '#models/PaymentSplit.ts';
import { dbConnect } from '#utils/db.ts';
import { error } from '@sveltejs/kit';
import { requireAuth } from '#lib/server/middleware/auth.ts';

export const GET: RequestHandler = async ({ params, locals }) => {
  await requireAuth(locals);

  const { id } = params;

  await dbConnect();

  try {
    const payment = await Payment.findById(id).populate('splits').lean();

    if (!payment) {
      throw error(404, 'Payment not found');
    }

    return Response.json({ payment });
  } catch (e: unknown) {
    if (e && typeof e === 'object' && 'status' in e && (e as { status: number }).status === 404) throw e;
    throw error(500, 'Failed to fetch payment');
  }
};

export const PUT: RequestHandler = async ({ params, request, locals }) => {
  const user = await requireAuth(locals);

  const { id } = params;
  const data = await request.json();

  await dbConnect();

  try {
    const payment = await Payment.findById(id);

    if (!payment) {
      throw error(404, 'Payment not found');
    }

    if (payment.createdBy !== user.nickname) {
      throw error(403, 'Not authorized to edit this payment');
    }

    const updatedPayment = await Payment.findByIdAndUpdate(
      id,
      {
        title: data.title,
        description: data.description,
        amount: data.amount,
        paidBy: data.paidBy,
        date: data.date ? new Date(data.date) : payment.date,
        image: data.image,
        category: data.category || payment.category,
        splitMethod: data.splitMethod
      },
      { returnDocument: 'after' }
    );

    if (data.splits) {
      await PaymentSplit.deleteMany({ paymentId: id } as any);

      const splitPromises = data.splits.map((split: { username: string; amount: number; proportion?: number; personalAmount?: number }) => {
        return PaymentSplit.create({
          paymentId: id,
          username: split.username,
          amount: split.amount,
          proportion: split.proportion,
          personalAmount: split.personalAmount
        } as any);
      });

      await Promise.all(splitPromises);
    }

    return Response.json({ success: true, payment: updatedPayment });
  } catch (e: unknown) {
    if (e && typeof e === 'object' && 'status' in e) throw e;
    throw error(500, 'Failed to update payment');
  }
};

export const DELETE: RequestHandler = async ({ params, locals }) => {
  const user = await requireAuth(locals);

  const { id } = params;

  await dbConnect();

  try {
    const payment = await Payment.findById(id);

    if (!payment) {
      throw error(404, 'Payment not found');
    }

    if (payment.createdBy !== user.nickname) {
      throw error(403, 'Not authorized to delete this payment');
    }

    await PaymentSplit.deleteMany({ paymentId: id } as any);
    await Payment.findByIdAndDelete(id);

    return Response.json({ success: true });
  } catch (e: unknown) {
    if (e && typeof e === 'object' && 'status' in e) throw e;
    throw error(500, 'Failed to delete payment');
  }
};
