import type {Route} from '@playwright/test';
export function fetchFixtureDocument(route: Route){
 // Retry only transient ECONNRESET failures; HTTP responses remain untouched.
 return route.fetch({maxRetries:2});
}
