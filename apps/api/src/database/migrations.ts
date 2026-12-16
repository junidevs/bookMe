/** Migrations run in order, once each, under an advisory lock. Never edit one that has shipped. */
export const migrations: readonly { id: string; sql: string }[] = [
  {
    id: '001_initial',
    sql: /* sql */ `
      create extension if not exists btree_gist;

      create table businesses (
        id uuid primary key default gen_random_uuid(),
        slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
        name text not null,
        time_zone text not null,
        -- The first owner to sign in with this verified e-mail claims the salon.
        owner_email text,
        owner_user_id uuid unique,
        created_at timestamptz not null default now()
      );

      create table opening_hours (
        business_id uuid not null references businesses (id) on delete cascade,
        weekday smallint not null check (weekday between 1 and 7),
        opens time not null,
        closes time not null check (closes > opens),
        primary key (business_id, weekday)
      );

      create table services (
        id uuid primary key,
        business_id uuid not null references businesses (id) on delete cascade,
        position int not null,
        name_pl text not null,
        name_en text not null,
        icon text not null check (icon in ('haircut', 'colouring', 'blowDry')),
        duration_minutes int not null check (duration_minutes between 5 and 600),
        price_minor int not null check (price_minor >= 0),
        currency char(3) not null,
        unique (business_id, position)
      );

      create table bookings (
        id uuid primary key default gen_random_uuid(),
        business_id uuid not null references businesses (id) on delete cascade,
        service_id uuid not null references services (id),
        starts_at timestamptz not null,
        ends_at timestamptz not null check (ends_at > starts_at),
        status text not null default 'confirmed' check (status in ('confirmed', 'cancelled')),
        customer_name text not null check (length(customer_name) between 1 and 100),
        customer_email text not null check (length(customer_email) between 3 and 254),
        lang text not null default 'pl' check (lang in ('pl', 'en')),
        demo boolean not null default false,
        idempotency_key text,
        request_hash text,
        created_at timestamptz not null default now(),
        cancelled_at timestamptz,
        -- The database, not the code, refuses a second booking of the same time.
        constraint bookings_no_overlap exclude using gist (
          business_id with =,
          tstzrange(starts_at, ends_at) with &&
        ) where (status = 'confirmed'),
        constraint bookings_idempotency unique (business_id, idempotency_key)
      );
      create index bookings_business_starts on bookings (business_id, starts_at);

      create table reviews (
        id uuid primary key,
        business_id uuid not null references businesses (id) on delete cascade,
        author text not null,
        rating smallint not null check (rating between 1 and 5),
        body text not null,
        created_at timestamptz not null
      );
      create index reviews_business on reviews (business_id, created_at desc);

      create table users (
        id uuid primary key default gen_random_uuid(),
        sub text not null unique,
        email text,
        name text,
        created_at timestamptz not null default now()
      );
      alter table businesses
        add constraint businesses_owner foreign key (owner_user_id) references users (id);

      -- Only the SHA-256 of a session token is stored.
      create table sessions (
        token_hash bytea primary key,
        user_id uuid not null references users (id) on delete cascade,
        created_at timestamptz not null default now(),
        expires_at timestamptz not null,
        revoked_at timestamptz
      );
      create index sessions_user on sessions (user_id);
      create index sessions_expires on sessions (expires_at);

      -- One sign-in in progress: PKCE verifier, state and nonce, keyed by the hash of a cookie.
      create table auth_flows (
        flow_hash bytea primary key,
        state text not null,
        nonce text not null,
        code_verifier text not null,
        return_to text not null,
        expires_at timestamptz not null
      );

      create table rate_limits (
        key text primary key,
        hits int not null,
        expires_at timestamptz not null,
        blocked_until timestamptz
      );

      -- Who did what, without personal data.
      create table audit_log (
        id bigint generated always as identity primary key,
        at timestamptz not null default now(),
        action text not null,
        user_id uuid,
        business_id uuid,
        target_id uuid,
        request_id text
      );
      create index audit_log_at on audit_log (at);
    `,
  },
  {
    id: '002_staff',
    sql: /* sql */ `
      -- People who work in a salon besides its owner (businesses.owner_user_id). They see the
      -- agenda and cancel visits; only the owner manages the team.
      create table business_staff (
        business_id uuid not null references businesses (id) on delete cascade,
        user_id uuid not null references users (id) on delete cascade,
        created_at timestamptz not null default now(),
        primary key (business_id, user_id)
      );
      -- One salon per account, so a session always means one salon.
      create unique index business_staff_user on business_staff (user_id);

      -- An invitation is taken by the first sign-in with this verified e-mail.
      create table staff_invitations (
        id uuid primary key default gen_random_uuid(),
        business_id uuid not null references businesses (id) on delete cascade,
        email text not null check (email = lower(email) and length(email) between 3 and 254),
        invited_by uuid references users (id) on delete set null,
        created_at timestamptz not null default now(),
        expires_at timestamptz not null,
        accepted_by uuid references users (id) on delete set null,
        accepted_at timestamptz,
        revoked_at timestamptz
      );
      create unique index staff_invitations_open on staff_invitations (business_id, email)
        where accepted_at is null and revoked_at is null;
      create index staff_invitations_email on staff_invitations (email)
        where accepted_at is null and revoked_at is null;
    `,
  },
];
