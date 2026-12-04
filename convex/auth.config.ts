// Nexus Knowledge Base (4.8.5): Convex trusts the Nexus sign-in people already have (Supabase Auth).
// Supabase signs its tokens with an ES256 key published at the JWKS URL below; Convex checks every request against it,
// so nobody makes a second account. `aud` on Supabase tokens is "authenticated".
const SUPABASE = "https://yzbnxpkuhlxsuwzbjifx.supabase.co";
export default {
  providers: [
    {
      type: "customJwt",
      applicationID: "authenticated",
      issuer: `${SUPABASE}/auth/v1`,
      jwks: `${SUPABASE}/auth/v1/.well-known/jwks.json`,
      algorithm: "ES256",
    },
  ],
};
