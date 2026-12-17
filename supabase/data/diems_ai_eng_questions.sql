-- Seed 20 AI Engineer Intern MCQs into the latest DIEMS drive (requires migration 0007).
-- Idempotent: skips any question whose question_text already exists in (drive_id, 'AI_ENG').

do $$
declare
  v_drive_id   uuid;
  v_drive_name text;
  v_base_order int;
  v_inserted   int := 0;
begin
  -- 1. Locate the latest DIEMS drive
  select d.id, d.name
    into v_drive_id, v_drive_name
    from public.drives d
    join public.colleges c on c.id = d.college_id
   where c.name ilike '%DIEMS%'
      or c.name ilike '%Deogiri%'
      or d.name ilike '%DIEMS%'
   order by d.created_at desc, d.scheduled_start desc
   limit 1;

  if v_drive_id is null then
    raise exception 'No DIEMS drive found. Create a college/drive for DIEMS first.';
  end if;

  -- 2. Ensure AI_ENG domain exists and is attached to this drive
  insert into public.domains (id, name)
  values ('AI_ENG', 'AI Engineer Intern')
  on conflict (id) do nothing;

  insert into public.drive_domains (drive_id, domain_id)
  values (v_drive_id, 'AI_ENG')
  on conflict (drive_id, domain_id) do nothing;

  -- 3. Insert 20 MCQs (1 mark each, no duplicates)
  select coalesce(max(display_order), 0)
    into v_base_order
    from public.questions
   where drive_id = v_drive_id
     and domain_id = 'AI_ENG';

  with seed (ord, question_text, options, correct_option_id, marks) as (
    values
      (1,
       'What is the primary purpose of a training dataset in supervised learning?',
       jsonb_build_array(
         jsonb_build_object('id', 'a', 'text', 'To evaluate the final model only'),
         jsonb_build_object('id', 'b', 'text', 'To teach the model patterns between inputs and known outputs'),
         jsonb_build_object('id', 'c', 'text', 'To store model architecture'),
         jsonb_build_object('id', 'd', 'text', 'To reduce the number of input features')
       ),
       'b', 1),
      (2,
       'Which of the following is a classification problem?',
       jsonb_build_array(
         jsonb_build_object('id', 'a', 'text', 'Predicting the temperature for tomorrow'),
         jsonb_build_object('id', 'b', 'text', 'Estimating the price of a house'),
         jsonb_build_object('id', 'c', 'text', 'Predicting whether an email is spam or not spam'),
         jsonb_build_object('id', 'd', 'text', 'Forecasting monthly sales revenue')
       ),
       'c', 1),
      (3,
       'What does overfitting mean in machine learning?',
       jsonb_build_array(
         jsonb_build_object('id', 'a', 'text', 'The model performs poorly on both training and test data'),
         jsonb_build_object('id', 'b', 'text', 'The model learns the training data too closely and generalizes poorly to unseen data'),
         jsonb_build_object('id', 'c', 'text', 'The model has too few parameters to learn patterns'),
         jsonb_build_object('id', 'd', 'text', 'The dataset contains no missing values')
       ),
       'b', 1),
      (4,
       'Which metric is generally appropriate for evaluating a classification model when the classes are reasonably balanced?',
       jsonb_build_array(
         jsonb_build_object('id', 'a', 'text', 'Mean Squared Error'),
         jsonb_build_object('id', 'b', 'text', 'R-squared'),
         jsonb_build_object('id', 'c', 'text', 'Accuracy'),
         jsonb_build_object('id', 'd', 'text', 'Mean Absolute Error')
       ),
       'c', 1),
      (5,
       'What is the purpose of splitting data into training and test sets?',
       jsonb_build_array(
         jsonb_build_object('id', 'a', 'text', 'To increase the number of features'),
         jsonb_build_object('id', 'b', 'text', 'To evaluate how well a model generalizes to unseen data'),
         jsonb_build_object('id', 'c', 'text', 'To remove all outliers'),
         jsonb_build_object('id', 'd', 'text', 'To guarantee 100% model accuracy')
       ),
       'b', 1),
      (6,
       'Which Python data structure stores key-value pairs?',
       jsonb_build_array(
         jsonb_build_object('id', 'a', 'text', 'List'),
         jsonb_build_object('id', 'b', 'text', 'Tuple'),
         jsonb_build_object('id', 'c', 'text', 'Dictionary'),
         jsonb_build_object('id', 'd', 'text', 'Set')
       ),
       'c', 1),
      (7,
       'What is the output of `len([10, 20, 30, 40])` in Python?',
       jsonb_build_array(
         jsonb_build_object('id', 'a', 'text', '3'),
         jsonb_build_object('id', 'b', 'text', '4'),
         jsonb_build_object('id', 'c', 'text', '5'),
         jsonb_build_object('id', 'd', 'text', '10')
       ),
       'b', 1),
      (8,
       'Which Python library is commonly used for numerical array operations?',
       jsonb_build_array(
         jsonb_build_object('id', 'a', 'text', 'NumPy'),
         jsonb_build_object('id', 'b', 'text', 'Flask'),
         jsonb_build_object('id', 'c', 'text', 'BeautifulSoup'),
         jsonb_build_object('id', 'd', 'text', 'Selenium')
       ),
       'a', 1),
      (9,
       'In pandas, which method is commonly used to identify missing values in a DataFrame?',
       jsonb_build_array(
         jsonb_build_object('id', 'a', 'text', 'drop_duplicates()'),
         jsonb_build_object('id', 'b', 'text', 'isnull()'),
         jsonb_build_object('id', 'c', 'text', 'sort_values()'),
         jsonb_build_object('id', 'd', 'text', 'groupby()')
       ),
       'b', 1),
      (10,
       'What does feature scaling help with?',
       jsonb_build_array(
         jsonb_build_object('id', 'a', 'text', 'Converting classification into regression'),
         jsonb_build_object('id', 'b', 'text', 'Bringing numerical features to comparable scales'),
         jsonb_build_object('id', 'c', 'text', 'Removing the target variable'),
         jsonb_build_object('id', 'd', 'text', 'Increasing the number of rows')
       ),
       'b', 1),
      (11,
       'What is the main role of an activation function in a neural network?',
       jsonb_build_array(
         jsonb_build_object('id', 'a', 'text', 'To introduce non-linearity'),
         jsonb_build_object('id', 'b', 'text', 'To store training data'),
         jsonb_build_object('id', 'c', 'text', 'To split the dataset'),
         jsonb_build_object('id', 'd', 'text', 'To calculate database queries')
       ),
       'a', 1),
      (12,
       'Which algorithm is commonly used to update neural network weights during training?',
       jsonb_build_array(
         jsonb_build_object('id', 'a', 'text', 'K-Means'),
         jsonb_build_object('id', 'b', 'text', 'Backpropagation with an optimizer such as gradient descent'),
         jsonb_build_object('id', 'c', 'text', 'Apriori'),
         jsonb_build_object('id', 'd', 'text', 'Breadth-First Search')
       ),
       'b', 1),
      (13,
       'What does an epoch represent during neural network training?',
       jsonb_build_array(
         jsonb_build_object('id', 'a', 'text', 'One complete pass through the training dataset'),
         jsonb_build_object('id', 'b', 'text', 'One prediction made by the model'),
         jsonb_build_object('id', 'c', 'text', 'One neuron in a hidden layer'),
         jsonb_build_object('id', 'd', 'text', 'The number of classes in the dataset')
       ),
       'a', 1),
      (14,
       'Which layer is commonly used to extract local spatial features from images?',
       jsonb_build_array(
         jsonb_build_object('id', 'a', 'text', 'Convolutional layer'),
         jsonb_build_object('id', 'b', 'text', 'Embedding lookup table only'),
         jsonb_build_object('id', 'c', 'text', 'Output-only layer'),
         jsonb_build_object('id', 'd', 'text', 'Database layer')
       ),
       'a', 1),
      (15,
       'What is the purpose of a validation dataset?',
       jsonb_build_array(
         jsonb_build_object('id', 'a', 'text', 'To train the model''s weights directly in every training step'),
         jsonb_build_object('id', 'b', 'text', 'To tune model choices and monitor generalization during development'),
         jsonb_build_object('id', 'c', 'text', 'To replace the training dataset'),
         jsonb_build_object('id', 'd', 'text', 'To permanently store predictions')
       ),
       'b', 1),
      (16,
       'In a transformer model, what is the primary purpose of self-attention?',
       jsonb_build_array(
         jsonb_build_object('id', 'a', 'text', 'To allow tokens to use information from other tokens in the sequence'),
         jsonb_build_object('id', 'b', 'text', 'To remove all tokens from the input'),
         jsonb_build_object('id', 'c', 'text', 'To convert every token into an image'),
         jsonb_build_object('id', 'd', 'text', 'To store model weights in a database')
       ),
       'a', 1),
      (17,
       'What is a token in the context of a large language model?',
       jsonb_build_array(
         jsonb_build_object('id', 'a', 'text', 'A unit of text processed by the model, such as a word or word fragment'),
         jsonb_build_object('id', 'b', 'text', 'A GPU device'),
         jsonb_build_object('id', 'c', 'text', 'A database table'),
         jsonb_build_object('id', 'd', 'text', 'A model evaluation metric')
       ),
       'a', 1),
      (18,
       'What is the purpose of embeddings in AI applications?',
       jsonb_build_array(
         jsonb_build_object('id', 'a', 'text', 'To represent items such as text as numerical vectors that capture useful semantic information'),
         jsonb_build_object('id', 'b', 'text', 'To encrypt database passwords'),
         jsonb_build_object('id', 'c', 'text', 'To increase image resolution'),
         jsonb_build_object('id', 'd', 'text', 'To execute Python code automatically')
       ),
       'a', 1),
      (19,
       'What does Retrieval-Augmented Generation (RAG) do?',
       jsonb_build_array(
         jsonb_build_object('id', 'a', 'text', 'Trains a language model from scratch for every user query'),
         jsonb_build_object('id', 'b', 'text', 'Retrieves relevant external information and provides it as context to a generative model'),
         jsonb_build_object('id', 'c', 'text', 'Replaces the need for a language model with a database'),
         jsonb_build_object('id', 'd', 'text', 'Converts every prompt into source code')
       ),
       'b', 1),
      (20,
       'Why is it useful to evaluate an AI model on data that was not used for training?',
       jsonb_build_array(
         jsonb_build_object('id', 'a', 'text', 'It guarantees that the model will never make mistakes'),
         jsonb_build_object('id', 'b', 'text', 'It helps estimate how the model may perform on unseen real-world data'),
         jsonb_build_object('id', 'c', 'text', 'It removes the need for model monitoring'),
         jsonb_build_object('id', 'd', 'text', 'It always increases training accuracy')
       ),
       'b', 1)
  ),
  to_insert as (
    select s.question_text, s.options, s.correct_option_id, s.marks,
           row_number() over (order by s.ord) as seq
      from seed s
     where not exists (
       select 1
         from public.questions q
        where q.drive_id = v_drive_id
          and q.domain_id = 'AI_ENG'
          and q.question_text = s.question_text
     )
  )
  insert into public.questions (drive_id, domain_id, question_text, options, correct_option_id, marks, display_order)
  select v_drive_id, 'AI_ENG', t.question_text, t.options, t.correct_option_id, t.marks, v_base_order + t.seq
    from to_insert t;

  get diagnostics v_inserted = row_count;
  raise notice 'Drive: % (%) | Domain: AI_ENG | Inserted questions: %', v_drive_name, v_drive_id, v_inserted;
end $$;
