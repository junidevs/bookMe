<script setup lang="ts">
import { localDate, type ApiClient, type TeamMember, type TeamResponse } from '@bookme/contracts';
import { formatLongDate, t, type Lang, type MessageKey } from '@bookme/i18n';
import { teamProblem } from '../lib/agenda.ts';

/** The owner's team: staff and open invitations. Shown only to the owner; the API checks it too. */
const props = defineProps<{ api: ApiClient; lang: Lang; timeZone: string }>();
const emit = defineEmits<{ signedOut: [] }>();

const text = (key: MessageKey, params?: Record<string, string | number>): string =>
  t(props.lang, key, params);

const team = ref<TeamResponse | null>(null);
const email = ref('');
const busy = ref(false);
const message = ref<{ kind: 'ok' | 'error'; text: string } | null>(null);

function fail(error: unknown): void {
  const problem = teamProblem(error);
  if (problem === 'signed-out') emit('signedOut');
  else message.value = { kind: 'error', text: text(problem) };
}

async function load(): Promise<void> {
  try {
    team.value = await props.api.team();
  } catch (error) {
    fail(error);
  }
}

async function invite(): Promise<void> {
  const address = email.value.trim();
  if (!address) return;
  busy.value = true;
  message.value = null;
  try {
    const created = await props.api.invite({ email: address });
    email.value = '';
    message.value = { kind: 'ok', text: text('team.invited', { email: created.email }) };
    await load();
  } catch (error) {
    fail(error);
  } finally {
    busy.value = false;
  }
}

async function revoke(id: string): Promise<void> {
  busy.value = true;
  message.value = null;
  try {
    await props.api.revokeInvitation(id);
    await load();
  } catch (error) {
    fail(error);
  } finally {
    busy.value = false;
  }
}

async function remove(member: TeamMember): Promise<void> {
  if (!window.confirm(text('team.removeConfirm', { name: member.name || member.email }))) return;
  busy.value = true;
  message.value = null;
  try {
    await props.api.removeStaff(member.userId);
    await load();
  } catch (error) {
    fail(error);
  } finally {
    busy.value = false;
  }
}

const day = (iso: string): string =>
  formatLongDate(localDate(new Date(iso), props.timeZone), props.lang);

onMounted(load);
</script>

<template>
  <section class="team card">
    <ul v-if="team" class="people">
      <li
        v-for="member in team.members"
        :key="member.userId"
        class="person"
        :data-role="member.role"
      >
        <div class="person-body">
          <p class="person-name">{{ member.name || member.email }}</p>
          <p class="muted person-email">{{ member.email }}</p>
        </div>
        <p class="role">{{ text(member.role === 'owner' ? 'team.owner' : 'team.staff') }}</p>
        <button
          v-if="member.role === 'staff'"
          type="button"
          class="secondary"
          :disabled="busy"
          :aria-label="text('team.removeLabel', { name: member.name || member.email })"
          @click="remove(member)"
        >
          {{ text('team.remove') }}
        </button>
      </li>
    </ul>

    <template v-if="team && team.invitations.length > 0">
      <h3>{{ text('team.invitations') }}</h3>
      <ul class="people">
        <li
          v-for="invitation in team.invitations"
          :key="invitation.id"
          class="person"
          data-role="invited"
        >
          <div class="person-body">
            <p class="person-name">{{ invitation.email }}</p>
            <p class="muted">
              {{ text('team.invitationExpires', { date: day(invitation.expiresAt) }) }}
            </p>
          </div>
          <button
            type="button"
            class="secondary"
            :disabled="busy"
            :aria-label="text('team.revokeLabel', { email: invitation.email })"
            @click="revoke(invitation.id)"
          >
            {{ text('team.revoke') }}
          </button>
        </li>
      </ul>
    </template>

    <form class="invite" @submit.prevent="invite">
      <label for="invite-email">{{ text('team.email') }}</label>
      <div class="invite-row">
        <input
          id="invite-email"
          v-model="email"
          type="email"
          autocomplete="off"
          required
          maxlength="254"
        />
        <button type="submit" class="primary" :disabled="busy">{{ text('team.invite') }}</button>
      </div>
    </form>
    <p
      v-if="message"
      :role="message.kind === 'error' ? 'alert' : 'status'"
      :class="message.kind === 'error' ? 'error' : 'ok'"
    >
      {{ message.text }}
    </p>
  </section>
</template>
