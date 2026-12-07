import { EnvHttpProxyAgent, setGlobalDispatcher } from "undici";
import { createLoggingInterceptor } from "./http-logger";
import { createUserAgentInterceptor } from "./http-user-agent";

/** Installs the global fetch dispatcher with User-Agent, logging and proxy support.
 *
 * Respects the standard HTTP proxy environment variables:
 *   HTTPS_PROXY / https_proxy, HTTP_PROXY / http_proxy,
 *   NO_PROXY / no_proxy (comma-separated list of hosts to bypass).
 *
 * @param userAgent - The User-Agent sent on every request (e.g. "bee/1.2.3").
 */
const installHttpDispatcher = (userAgent: string): void => {
  const agent = new EnvHttpProxyAgent().compose(
    createUserAgentInterceptor(userAgent),
    createLoggingInterceptor(),
  );
  setGlobalDispatcher(agent);
};

export { installHttpDispatcher };
