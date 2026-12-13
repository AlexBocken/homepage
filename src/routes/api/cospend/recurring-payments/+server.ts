import type { RequestHandler } from '@sveltejs/kit';
import { RecurringPayment, type IRecurringPayment } from '#models/RecurringPayment.ts';
import { dbConnect } from '#utils/db.ts';
import { error } from '@sveltejs/kit';
import { calculateNextExecutionDate, validateCronExpression } from '#lib/utils/recurring.ts';
import { PAYMENT_CATEGORIES, RECURRING_FREQUENCIES } from '#lib/js/cospendI18n.ts';
import { assertPersonalWithinTotal, isSplitMethod } from '#lib/server/cospendValidation.ts';
import { requireAuth } from '#lib/server/middleware/auth.ts';

export const GET: RequestHandler = async ({ locals, url }) => {
  await requireAuth(locals);

  const limit = parseInt(url.searchParams.get('limit') || '50');
  const offset = parseInt(url.searchParams.get('offset') || '0');
  const activeOnly = url.searchParams.get('active') === 'true';

  await dbConnect();
  
  try {
    const query: Record<string, unknown> = {};
    if (activeOnly) {
      query.isActive = true;
    }

    const recurringPayments = await RecurringPayment.find(query)
      .sort({ nextExecutionDate: 1, createdAt: -1 })
      .limit(limit)
      .skip(offset)
      .lean();

    return Response.json({ recurringPayments });
  } catch (e) {
    console.error('Error fetching recurring payments:', e);
    throw error(500, 'Failed to fetch recurring payments');
  }
};

export const POST: RequestHandler = async ({ request, locals }) => {
  const user = await requireAuth(locals);

  const data = await request.json();
  const { 
    title, 
    description, 
    amount, 
    paidBy, 
    category, 
    splitMethod, 
    splits, 
    frequency, 
    cronExpression,
    startDate,
    endDate
  } = data;

  if (!title || !amount || !paidBy || !splitMethod || !splits || !frequency) {
    throw error(400, 'Missing required fields');
  }

  if (amount <= 0) {
    throw error(400, 'Amount must be positive');
  }

  if (!isSplitMethod(splitMethod)) {
    throw error(400, 'Invalid split method');
  }

  if (!(RECURRING_FREQUENCIES as readonly string[]).includes(frequency)) {
    throw error(400, 'Invalid frequency');
  }

  if (frequency === 'custom') {
    if (!cronExpression || !validateCronExpression(cronExpression)) {
      throw error(400, 'Valid cron expression required for custom frequency');
    }
  }

  if (category && !PAYMENT_CATEGORIES.includes(category)) {
    throw error(400, 'Invalid category');
  }

  assertPersonalWithinTotal(splitMethod, splits, amount);

  await dbConnect();
  
  try {
    const recurringPaymentData = {
      title,
      description,
      amount,
      currency: 'CHF',
      paidBy,
      category: category || 'groceries',
      splitMethod,
      splits,
      frequency,
      cronExpression: frequency === 'custom' ? cronExpression : undefined,
      startDate: startDate ? new Date(startDate) : new Date(),
      endDate: endDate ? new Date(endDate) : undefined,
      createdBy: user.nickname,
      isActive: true,
      nextExecutionDate: new Date() // Will be calculated below
    };

    // Calculate the next execution date
    recurringPaymentData.nextExecutionDate = calculateNextExecutionDate({
      ...recurringPaymentData,
      frequency,
      cronExpression
    } as IRecurringPayment, recurringPaymentData.startDate);

    const recurringPayment = await RecurringPayment.create(recurringPaymentData);

    return Response.json({ 
      success: true, 
      recurringPayment: recurringPayment._id 
    });

  } catch (e) {
    console.error('Error creating recurring payment:', e);
    throw error(500, 'Failed to create recurring payment');
  }
};