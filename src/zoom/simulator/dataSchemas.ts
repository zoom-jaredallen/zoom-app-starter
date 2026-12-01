import { z } from 'zod';

export const RunningContextSchema = z.enum([
  'inChat', 'inMeeting', 'inImmersive', 'inWebinar', 'inMainClient', 'inPhone',
  'inCollaborate', 'inCamera', 'inDigitalSignage', 'inContactCenter', 'inMail',
  'inCollaborateSidecar', 'inMeetingChat',
]);
export const ViewSchema = z.enum(['expanded', 'collapsed']);
export const ThemeSchema = z.enum(['light', 'dark', 'system']);
export const UserSchema = z.strictObject({
  status: z.enum(['unauthenticated', 'authenticated', 'authorized']),
  screenName: z.string(), participantId: z.string(), participantUUID: z.string(), role: z.string(),
});
export const EngagementContextSchema = z.strictObject({
  engagementId: z.string().min(1), startTime: z.number().finite(), acceptTime: z.number().finite().optional(),
  queueId: z.string().optional(), queueName: z.string().optional(), isTransfer: z.string().optional(),
  transferType: z.string().optional(), transferFromAgentId: z.string().optional(),
  transferFromAgentName: z.string().optional(),
});
const ConsumerSchema = z.strictObject({
  consumerId: z.string().optional(), consumerDisplayName: z.string().optional(),
  consumerNumber: z.string().optional(), consumerEmail: z.string().optional(),
});
export const EngagementStatusSchema = z.strictObject({
  engagementId: z.string().min(1), endTime: z.number().finite().optional(),
  state: z.enum(['active', 'inactive', 'wrap-up', 'end']),
  channel: z.enum(['voice', 'video', 'messaging', 'email']),
  source: z.enum(['video_webVideo', 'video_inAppVideo', 'video_kiosk', 'messaging_webChat',
    'messaging_inAppChat', 'messaging_facebook', 'messaging_whatsapp', 'messaging_sms', '']),
  isConference: z.string(), assignedAgentId: z.string().optional(),
  assignedAgentName: z.string().optional(), consumers: z.array(ConsumerSchema),
});
export const EngagementVariableSchema = z.strictObject({
  id: z.string().min(1), name: z.string().optional(), value: z.json(),
});
export const AppVariableSchema = z.strictObject({
  id: z.string().min(1), name: z.string(),
  type: z.enum(['globalSystem', 'globalCustom', 'addressbookCustom']),
  dataType: z.enum(['string', 'number', 'boolean', 'date-time', 'currency', 'percent',
    'email', 'url', 'phone-number, E.164', 'picklist']), defaultValue: z.json().optional(),
});
