/* MarketPulse Pro 6.21 · identifiers that are no longer in today's NSE / BSE lists but do have a live scrip.
 *
 * Amit's holdings came from a statement import, so a symbol can be the old ticker of a renamed company, a broker's
 * short name, or a symbol the broker cut to six characters. Each entry below was resolved by hand and is backed by a
 * live instrument in the Upstox instruments master (the same list the price API keys on), never by a name that merely
 * looks similar: a wrong entry here would put a wrong rupee figure on his screen, which is worse than an empty row.
 *
 *   WELSPUNIND   Welspun India Ltd renamed to Welspun Living Ltd in 2023. Same ISIN (INE192B01031), NSE symbol
 *                changed to WELSPUNLIV. The old ticker is in no current list, the ISIN is unchanged, so the price
 *                follows the ISIN.
 *   UNIINF       Uniinfo Telecom Services Ltd, NSE UNIINFO, ISIN INE481Z01011. The imported symbol was cut to six
 *                characters; UNIINFO is the only listed scrip whose symbol starts with UNIINF.
 *   NIFTYAXIS    Axis Nifty 50 ETF, NSE NIFTYAXIS, ISIN INF846K01W98. An ETF, so it is in neither the equity list
 *                nor the BSE bhavcopy the app carries.
 *   ICICISILVE   ICICI Prudential Silver ETF, NSE/BSE SILVERIETF, ISIN INF109KC1Y56. Upstox's own name for the NSE
 *                line of this fund is "ICICIPRAMC - ICICISILVE", which is where the imported symbol comes from.
 *
 * An identifier that is not here and not in the lists stays unresolved on purpose: the row keeps saying it has no
 * price, and Settings > the Upstox misses list keeps the identifier so the same list can be produced again.
 * Fields: isin (what Upstox keys on), y (Yahoo symbol for the public route), nse (current NSE symbol), name.
 */
((g) => {
  'use strict';
  g.SYM_ALIAS = {
    WELSPUNIND: { isin: 'INE192B01031', y: 'WELSPUNLIV.NS', nse: 'WELSPUNLIV', name: 'Welspun Living Ltd (was Welspun India)' },
    UNIINF: { isin: 'INE481Z01011', y: 'UNIINFO.NS', nse: 'UNIINFO', name: 'Uniinfo Telecom Services Ltd' },
    NIFTYAXIS: { isin: 'INF846K01W98', y: 'NIFTYAXIS.NS', nse: 'NIFTYAXIS', name: 'Axis Nifty 50 ETF' },
    ICICISILVE: { isin: 'INF109KC1Y56', y: 'SILVERIETF.NS', nse: 'SILVERIETF', name: 'ICICI Prudential Silver ETF' }
  };
})(typeof window !== 'undefined' ? window : this);
