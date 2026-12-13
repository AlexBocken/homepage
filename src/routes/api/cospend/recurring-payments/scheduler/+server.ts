import type { RequestHandler } from '@sveltejs/kit';
import { error } from '@sveltejs/kit';
import { recurringPaymentScheduler } from '#lib/server/scheduler.ts';
import { requireAuth } from '#lib/server/middleware/auth.ts';
import { rethrowHttp } from '#lib/server/middleware/httpErrors.ts';

export const GET: RequestHandler = async ({ locals }) => {
  await requireAuth(locals);

  try {
    const status = recurringPaymentScheduler.getStatus();
    return Response.json({
      success: true,
      scheduler: status,
      message: status.isScheduled ? 'Scheduler is running' : 'Scheduler is stopped'
    });
  } catch (e) {
    console.error('Error getting scheduler status:', e);
    throw error(500, 'Failed to get scheduler status');
  }
};

export const POST: RequestHandler = async ({ request, locals }) => {
  await requireAuth(locals);

  try {
    const body = await request.json();
    const { action } = body;

    switch (action) {
      case 'execute':
        await recurringPaymentScheduler.executeNow();
        return Response.json({
          success: true,
          message: 'Manual execution completed'
        });

      case 'status':
        const status = recurringPaymentScheduler.getStatus();
        return Response.json({
          success: true,
          scheduler: status
        });

      default:
        throw error(400, 'Invalid action. Use "execute" or "status"');
    }
  } catch (e) {
    rethrowHttp(e);
    console.error('Error in scheduler API:', e);
    throw error(500, 'Scheduler operation failed');
  }
};