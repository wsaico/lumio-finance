-- Formato numérico guardado en el perfil: el mismo en el teléfono y en la web
alter table public.profiles
  add column if not exists number_format text
  check (number_format is null or number_format in ('1,234.56', '1.234,56'));
