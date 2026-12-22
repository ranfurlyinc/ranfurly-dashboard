import { handleSendInvitationEmailRequest } from '../src/server/email-handlers.ts';

export default async function handler(req: any, res: any): Promise<void> {
  await handleSendInvitationEmailRequest(req, res);
}
