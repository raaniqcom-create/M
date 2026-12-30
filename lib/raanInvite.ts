/** دعوةُ التسجيل في ران: روابطُها، ومتى تتوقّف. */
const IOS = { rider: 'https://apps.apple.com/app/id6797283295', captain: 'https://apps.apple.com/app/id6843284836' };
const ANDROID = {
  rider: 'https://play.google.com/store/apps/details?id=com.raan.rider',
  captain: 'https://play.google.com/store/apps/details?id=com.raan.captain',
};
export const RAAN_LINKS = { ios: IOS, android: ANDROID, other: { rider: 'https://raan.app/', captain: 'https://raan.app/drive' } };

/** تتوقّف وحدَها إن نُسيت: عرضٌ انتهى ويبقى معروضاً كذبٌ على الناس. يُمدَّد من هنا. */
const UNTIL = Date.parse('2027-03-01T00:00:00+03:00');
export const raanInviteOpen = (now = Date.now()): boolean => now < UNTIL;
