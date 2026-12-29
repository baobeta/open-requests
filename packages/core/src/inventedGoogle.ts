import type { Failure } from './commandResult.ts'
import type { GoogleClient } from './gmailSignIn.ts'
import { LOCAL_ADDRESS } from './localServer.ts'
import type { Environment } from './secretFiles.ts'

export type AddressesOfInventedGoogle = {
  endpoints: {
    oauth2AuthBaseUrl: string
    oauth2TokenUrl: string
    oauth2FederatedSignonPemCertsUrl: string
    oauth2RevokeUrl: string
  }
  rootUrl: string
}

export const PLACE_OF_INVENTED_GOOGLE =
  /^http:\/\/(?:(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)*localhost|127\.0\.0\.1)(?::\d+)?$/

export const PROBLEM_OF_INVENTED_GOOGLE =
  'INVENTED_GOOGLE_ADDRESS must be http, a host on this computer and a port and nothing else, for example http://invented-google.localhost:8090. It is only for a trial'

const PROBLEM_OF_INVENTED_CLIENT = 'GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be the same as for the page'

const USUAL_PORT = 80

export const USES_INVENTED_GOOGLE =
  'The Google is invented, because INVENTED_GOOGLE_ADDRESS is set. Nothing here is real, and everybody can sign in as everybody'

export const describeInventedGoogle = (address: string): AddressesOfInventedGoogle => ({
  endpoints: {
    oauth2AuthBaseUrl: `${address}/permission`,
    oauth2TokenUrl: `${address}/token`,
    oauth2FederatedSignonPemCertsUrl: `${address}/certificates`,
    oauth2RevokeUrl: `${address}/revoke`,
  },
  rootUrl: `${address}/`,
})

export const chooseGoogle = (inventedGoogle: string | null): Partial<AddressesOfInventedGoogle> =>
  inventedGoogle === null ? {} : describeInventedGoogle(inventedGoogle)

export const readPlaceOfInventedGoogle = (
  environment: Environment,
):
  | { outcome: 'read'; client: GoogleClient; place: { listenAddress: string; port: number; publicAddress: string } }
  | Failure => {
  const publicAddress = environment.INVENTED_GOOGLE_ADDRESS?.trim() ?? ''
  const clientId = environment.GOOGLE_CLIENT_ID?.trim() ?? ''
  const clientSecret = environment.GOOGLE_CLIENT_SECRET?.trim() ?? ''
  if (!PLACE_OF_INVENTED_GOOGLE.test(publicAddress)) return { outcome: 'failed', reason: PROBLEM_OF_INVENTED_GOOGLE }
  if (clientId === '' || clientSecret === '') return { outcome: 'failed', reason: PROBLEM_OF_INVENTED_CLIENT }
  const port = Number(publicAddress.split(':')[2] ?? USUAL_PORT)
  const listenAddress = environment.LISTEN_ADDRESS?.trim() || LOCAL_ADDRESS
  return { outcome: 'read', client: { clientId, clientSecret }, place: { listenAddress, port, publicAddress } }
}

export const describeTrialGoogle = (arrivalsAddress: string): string =>
  `This Google is invented. To let a new email arrive, open ${arrivalsAddress}`
