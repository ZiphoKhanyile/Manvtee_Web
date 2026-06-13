const SUPABASE_URL = 'https://mniwnbwqqosozclxssus.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1uaXduYndxcW9zb3pjbHhzc3VzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODAwNjg0NTYsImV4cCI6MjA5NTY0NDQ1Nn0.jcng7lXoNzADWNWhdvPD666phllSUaI85h2s9FGYOlM';

window.supabaseClient =
  supabase.createClient(
    SUPABASE_URL,
    SUPABASE_ANON_KEY
  );