-- Create private storage bucket for original uploaded documents
insert into storage.buckets (id, name, public)
values ('echo-documents', 'echo-documents', false)
on conflict (id) do nothing;
