import type { ProviderSummary } from '@ismou-workspace/contracts';
import type { Provider } from '@ismou-workspace/ui';

/**
 * The mark of the provider a contact comes from: Google's logo for Google, the cloud for the rest.
 * A provider summary says no more: CardDAV servers (Nextcloud, iCloud) share one app, so both
 * draw the cloud.
 */
export function providerMark(provider: Pick<ProviderSummary, 'id'>): Provider {
  return provider.id === 'google' ? 'google' : 'nextcloud';
}
