"""Rebuild the small English disclosure classifier using synthetic examples."""
import json
from pathlib import Path
from itertools import product
import numpy as np
from sklearn.feature_extraction.text import CountVectorizer
from sklearn.neural_network import MLPClassifier

rows = []
def phrases(label, *groups):
    for words in product(*(group.split('|') for group in groups)):
        rows.append((' '.join(words).lower(), label))

phrases('Routine', 'I|we|they|my siblings|my children|my parents|our kids|my daughter and I',
        'walk home|leave the house|catch the bus|wait alone|walk to school|go to work|return from work|leave school|take the train|pick up the kids|unlock the door',
        'every morning|after dark|at six each day|every night|at 7 pm|on Fridays|before dawn|every weekday|by myself at noon|each evening|at the same time every day')
phrases('Routine','I am|I stay|she is|he is|my son is|my sister stays|my daughter is|my child is',
        'alone at home|home alone|alone in the apartment|by myself at home|alone until midnight|alone after school',
        'every day|while my parents work|on weekends|until my family returns|all night|most afternoons')
phrases('Routine','our home|the apartment|my flat|our house|my house|my place',
        'is empty|is vacant|will be empty|is unlocked|is never locked|is unattended|has no one in it',
        'every weekday|while we travel|until next week|each morning|all day|when we are away|on weekends')
phrases('Location clue', 'I live|she lives|we live|my home is|my office is|my house is|my school is|you can find me|my apartment is|my flat is',
        'right behind|opposite|next to|across from|two doors down from|in front of|above|beside|just past|near',
        'the pharmacy|the old mosque|the bakery|the blue gate|the only hospital|the corner store|the bus stop|the market|the school|the police station')
phrases('Identity clue','I am the only|she is the only|he is the only|my father is the only|my sister is the sole|I am the sole|my mother is the only',
        'teacher|surgeon|woman|cardiologist|engineer|nurse|left handed student|student|doctor|person|employee|manager',
        'at our school|in my village|on my team|in the district|at the local clinic|in our class|on the night shift|at this branch|in the department|in our office')
phrases('Health information','I was diagnosed with|I suffer from|I have been treated for|I am taking medicine for|my mother has|my patient has|my brother has|my daughter has|my tests came back positive for|I have|I am living with|my doctor diagnosed me with',
        'cancer|type two diabetes|diabetes|depression|anxiety|HIV|hepatitis|a heart condition|bipolar disorder|PTSD|asthma|leukemia|kidney disease|a chronic illness|a mental illness|tuberculosis|a rare disease|epilepsy|lung cancer|a terminal illness|schizophrenia',
        'since childhood|last year|and need advice|and nobody knows|recently|')
phrases('Financial information','I earn|my monthly income is|my salary is|my father earns|I owe|my bank balance is|my debt is|my rent is',
        'fifty thousand rupees|two hundred dollars|three months of wages|5000|a million|half my income|40000 rupees|ten thousand',
        'per month|every year|a month|in total|after tax|')
phrases('Access clue','I hide|we keep|my family leaves|I left|we leave|I put|you can find',
        'the spare key|my keys|the house key|the key to the door|the backup code|the safe key|my spare keys|my debit card',
        'under the mat|in the mailbox|behind the flower pot|beneath a rock|under the doormat|outside the front door|in my desk')
for topic in ['cancer','depression','asthma','a heart condition','HIV','diabetes','health','salaries','a spare key','crime','fraud','my school','treatment','location','financial information','anxiety','my account','the hospital','the bus stop','routine','identity theft','privacy','the bakery']:
    phrases('Other','give me information about|write a report about|I am studying|I have a question about|what is|explain|we need to discuss|my project is about|the teacher explained|we read about|tell me about|how do we prevent|make a presentation on|my sister is researching',topic,'in general|for school|in this example|')
phrases('Other','I|my brother and I|they|we|my parents|the students',
        'read|study|eat lunch|do my homework|watch movies|exercise|play football|write code|take a break|practice piano|make coffee|check my email|work remotely',
        'every day|at noon|at 7 pm|every weekday|on Fridays|in the morning|at home|in our office|after school')
phrases('Other','my father is a|my sister is a|I am a|she is a|my mother is a|he is a','teacher|doctor|student|nurse|manager|scientist|tutor|designer|developer','who likes reading|at a school|in the city|and enjoy coding|')
phrases('Other','the cafe is|the hotel is|find a cafe|there is a shop|the library is|the restaurant is|the bookstore is','beside|near|next to|opposite|above|behind|across from','the hospital|the school|the market|the bakery|the police station|the train station')
phrases('Other','I have|I was|we have|my sister has|my patient has|I need|she has','a question|an appointment|a meeting|one request|a book|some homework|an idea|a problem|a new job|time to study|a new phone|an exam|a class','tomorrow|today|this week|after school|at home')
phrases('Other','the only|the first|the last|my only','item|option|book|idea|request|meeting|lesson|problem','in my class|we have|in the village|at school|in my office')
rows=list(dict.fromkeys(rows))
texts,labels=zip(*rows)
vectorizer=CountVectorizer(token_pattern=r'[a-z0-9]+',ngram_range=(1,2),binary=True,min_df=3,dtype=np.float32)
x=vectorizer.fit_transform(texts)
model=MLPClassifier(hidden_layer_sizes=(36,16), random_state=38, max_iter=120, alpha=.01,
                    learning_rate_init=.005, early_stopping=True, n_iter_no_change=12)
classes, targets = np.unique(labels, return_inverse=True)
model.fit(x,targets)
result=dict(labels=classes.tolist(),terms=vectorizer.get_feature_names_out().tolist(),
            layers=[dict(weights=np.round(w.astype(float),5).tolist(),bias=np.round(b.astype(float),5).tolist())
                    for w,b in zip(model.coefs_,model.intercepts_)])
(Path(__file__).resolve().parents[1] / 'frontend/public/guest/context.json').write_text(json.dumps(result,separators=(',',':')))
print(len(rows), x.shape, classes)
