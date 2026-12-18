# Authentication & Security Architecture

## 1. Flow Enforcement
1. **Unauthenticated Visitor:**
   - Landing route redirects directly to `/login`.
   - The cinematic story is **never** presented before authentication.
2. **Authentication Options:**
   - **Google Identity Services (OAuth2/OIDC):** One-tap / popup credential sent to backend `/api/auth/google`, validated, and matched to a persistent Google Subject ID.
   - **Email & Password:** Cryptographically verified with HMAC-SHA256 password hashing.
3. **Onboarding Gate:**
   - If `profile_complete == false`, redirected to `/onboarding`.
4. **Cinematic Story Gate:**
   - If first-time user (`has_seen_story == false`), presented with the 6-scene scroll narrative at `/story`.
   - Skip Story bypasses directly to `/home`.
   - Returning users bypass directly to `/home` or their role dashboard.
5. **Authorization:**
   - Protected routes enforce role privileges (`donor`, `ngo`, `admin`).
   - The admin role cannot be self-registered publicly.

