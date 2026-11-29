# Administrator access provisioning

Administrator access is granted only by the persisted `public.user_roles` row. An email address, including one listed in deployment configuration, never grants administrator privileges.

## Provision an administrator

1. Verify the person's identity and authorization through your organization's approved process, out of band.
2. Confirm the exact Supabase Auth user UUID for that person in the Supabase dashboard. Do not identify the account by an email supplied in a request.
3. As a trusted project owner, run the following in the Supabase SQL editor, replacing the UUID with the verified account UUID:

```sql
insert into public.user_roles (user_id, role)
values ('00000000-0000-0000-0000-000000000000'::uuid, 'admin')
on conflict (user_id, role) do nothing;
```

4. Ask the administrator to sign in again and reconnect their MCP client so a fresh authorization flow includes the admin scope.
5. To revoke access, remove the persisted role:

```sql
delete from public.user_roles
where user_id = '00000000-0000-0000-0000-000000000000'::uuid
  and role = 'admin';
```

Role changes are re-read from the database when access tokens are verified and when MCP tools are invoked. Never expose the Supabase service-role key or grant users direct write access to `user_roles`.
