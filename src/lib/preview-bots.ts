/**
 * User agents of link-preview fetchers (WhatsApp, Viber, Facebook, Messenger,
 * Instagram DMs, iMessage, Telegram, LinkedIn, X, Slack, Discord…).
 *
 * Search engine crawlers are deliberately not in the list, so a
 * password-protected deployment stays out of search results while shared links
 * still unfurl. Kept free of other imports so `src/proxy.ts` stays small.
 */
const PREVIEW_BOT =
  /facebookexternalhit|Facebot|WhatsApp|Viber|TelegramBot|Twitterbot|LinkedInBot|Slackbot|Slack-ImgProxy|Discordbot|Pinterest|SkypeUriPreview|redditbot|Embedly|vkShare|Snapchat|Iframely/i;

export function isPreviewBot(userAgent: string | null | undefined): boolean {
  return Boolean(userAgent && PREVIEW_BOT.test(userAgent));
}
