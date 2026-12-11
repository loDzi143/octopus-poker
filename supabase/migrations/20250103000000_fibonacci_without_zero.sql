-- Fibonacci deck: 1, 2, 3, 5, 8 (no zero).
create or replace function public._scale_values(p_scale text, p_custom text[]) returns text[]
language sql immutable as $$
  select case p_scale
    when 'fibonacci' then array['1','2','3','5','8']
    when 'modified'  then array['0','½','1','2','3','5','8','13','20','40','100']
    when 'tshirt'    then array['XS','S','M','L','XL','XXL']
    when 'powers'    then array['0','1','2','4','8','16','32','64']
    else p_custom end
$$;
