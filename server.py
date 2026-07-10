import os
import json
import re
import string
import urllib.request
import urllib.error
import ssl
from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS

# Bypass SSL verification for NLTK downloads on macOS
try:
    _create_unverified_https_context = ssl._create_unverified_context
except AttributeError:
    pass
else:
    ssl._create_default_https_context = _create_unverified_https_context

# NLTK imports
import nltk
from nltk.corpus import stopwords
from nltk.tokenize import word_tokenize
from nltk.stem import WordNetLemmatizer

# scikit-learn imports
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

# Ensure NLTK packages are downloaded
for resource in ['punkt', 'stopwords', 'wordnet']:
    try:
        nltk.download(resource, quiet=True)
    except Exception as e:
        print(f"NLTK download error for {resource}: {e}")

# Initialize lemmatizer and stop words
lemmatizer = WordNetLemmatizer()
try:
    stop_words = set(stopwords.words('english'))
except Exception:
    stop_words = set()

# Initialize Flask App
# Serve static files from current folder (if index.html is present) or fallback to '../frontend'
current_dir = os.path.dirname(os.path.abspath(__file__))
if os.path.exists(os.path.join(current_dir, 'index.html')):
    static_dir = current_dir
else:
    static_dir = os.path.join(current_dir, '../frontend')

app = Flask(__name__, static_folder=static_dir, static_url_path='')
CORS(app)

# FAQ Dataset with simple answers and expanded descriptions
FAQ_DATA = [
    {
        "question": "What is the difference between a software engineer and a software developer?",
        "answer": "Think of a **Software Engineer** as an architect who designs the whole building, making sure the structure is safe. A **Software Developer** is like the builder who focuses on putting together specific parts, like building a room or a door.",
        "expanded_answer": "Here is a deeper look:\n- **Software Engineers** design the big picture. They plan how different systems talk to each other and focus on security, speed, and reliability. They use engineering math and design rules.\n- **Software Developers** focus on writing the actual code to make features work. They take the engineer's plans and build them into a working app.\n- *Note*: In many smaller companies, one person does both of these jobs!",
        "category": "general"
    },
    {
        "question": "What is CI/CD (Continuous Integration and Continuous Deployment / Continuous Delivery)?",
        "answer": "**CI/CD** is like an automated factory assembly line for software:\n- **Continuous Integration (CI)**: Automatically checks and tests any new code you write to make sure it doesn't break the old code.\n- **Continuous Deployment (CD)**: Automatically uploads the working code to the website so users can see it immediately.",
        "expanded_answer": "Here is how it works step-by-step:\n1. **Write Code**: You write new code on your laptop.\n2. **Test Automatically (CI)**: You save your code to a shared repository. The server immediately runs automated tests to check your changes. If a test fails, you get an alert to fix it.\n3. **Publish Automatically (CD)**: If all tests pass, the server automatically packs and uploads the new code to the live website so users get the update immediately without any manual help.",
        "category": "general"
    },
    {
        "question": "What is Git and how does it work (version control)?",
        "answer": "**Git** is like a 'save game' system for your code. It tracks every change you make. If you make a mistake, you can go back to a previous saved version. It also lets multiple people work on the same code without writing over each other's work.",
        "expanded_answer": "Here are the main terms explained simply:\n- **Commit**: Saving your work, like saving a file snapshot with a note.\n- **Branch**: An isolated copy of the code where you can test new ideas safely without breaking the main project.\n- **Merge**: Combining your branch changes back into the main project.\n- **Repository (Repo)**: The folder where Git stores all your files and their history.",
        "category": "general"
    },
    {
        "question": "What is the difference between SQL and NoSQL databases (relational vs non-relational)?",
        "answer": "It is about how data is organized:\n- **SQL**: Like a neat spreadsheet with fixed columns and rows. Great for organized data like bank accounts.\n- **NoSQL**: Like a folder of notebooks where every page can look different. Great for flexible data like social media posts.",
        "expanded_answer": "Let's compare them across different factors:\n- **Structure**: SQL databases use fixed tables and relationships (like linking a customer table to an orders table). NoSQL databases store data as documents, key-values, or graphs.\n- **Scaling**: SQL scales by making the computer bigger (adding RAM/CPU). NoSQL scales by adding more computers to share the load.\n- **Best Use**: SQL is best for finance, transactions, and structured lists. NoSQL is best for user profiles, real-time chats, and catalogs.",
        "category": "systems"
    },
    {
        "question": "What is clean code and refactoring?",
        "answer": "**Clean code** is code that is very easy for humans to read, understand, and change. It uses clear names for things, keeps tasks small and simple, and is kept clean by regularly reorganizing it (refactoring).",
        "expanded_answer": "Here are the top rules for writing clean code:\n- **Use Good Names**: Instead of naming a variable `x`, name it `days_until_expiration`.\n- **Do One Thing**: A function should only do one specific task (e.g., only calculate tax, not calculate tax and save it to a database).\n- **Don't Repeat Yourself (DRY)**: If you write the same code twice, put it in a single function and reuse it.\n- **Refactoring**: Cleaning up messy code without changing how it behaves.",
        "category": "practices"
    },
    {
        "question": "What is Docker and containerization?",
        "answer": "**Docker** is like a shipping container for your software. It packages your app and everything it needs into one box. This box will run exactly the same way on any computer, whether it's your laptop or a cloud server.",
        "expanded_answer": "Why developers love Docker:\n- **No 'It Works on My Machine'**: Since the Docker container holds everything the app needs, it behaves exactly the same on a Windows laptop, a Mac, or a Linux server.\n- **Isolation**: You can run different apps on the same computer without their settings clashing.\n- **Portability**: You can share your Docker container easily, and anyone can run it with a single command.",
        "category": "systems"
    },
    {
        "question": "What is an API (Application Programming Interface)?",
        "answer": "An **API** is like a waiter in a restaurant. You (the user) tell the waiter what you want. The waiter goes to the kitchen (the server), gets the food, and brings it back to you. It helps two different apps talk to each other.",
        "expanded_answer": "Here is a real example of an API:\n- When you buy a movie ticket online, the ticketing website uses an **API** to talk to your bank.\n- The website sends a request: 'Is there $15 in this user's account?'\n- The bank's system processes it and responds: 'Yes, payment approved.'\n- The API securely connects these two completely different systems so they can share information.",
        "category": "general"
    },
    {
        "question": "What is MVC (Model-View-Controller) architecture pattern?",
        "answer": "**MVC** splits a software application into three separate team members:\n- **Model (Brain)**: Holds the actual information.\n- **View (Screen)**: What the user sees on their screen.\n- **Controller (Manager)**: Takes instructions from the user and tells the Model and View what to do.",
        "expanded_answer": "Here is how the three parts work together when you click a button on a website:\n1. **User Action**: You click 'View Profile' on the screen (**View**).\n2. **Processing**: The **Controller** receives the click, asks the **Model** for your profile data from the database.\n3. **Updating**: The **Model** returns the data, and the **Controller** hands it to the **View** to display it beautifully on your screen.",
        "category": "systems"
    },
    {
        "question": "What is the difference between a compiler and an interpreter?",
        "answer": "It is about how code is translated into computer language:\n- **Compiler**: Translates a whole book from English to Spanish all at once *before* you read it.\n- **Interpreter**: Translates line-by-line out loud *while* you are reading it.",
        "expanded_answer": "Here is a comparison of both:\n- **Compiler**: Scans the entire program, checks for errors, and translates it into machine code (an `.exe` file). This takes time upfront, but the program runs very fast (e.g. C, C++, Rust).\n- **Interpreter**: Reads the code and executes it line-by-line. It starts running immediately and is easy to test, but runs slower overall (e.g. Python, JavaScript).",
        "category": "general"
    },
    {
        "question": "What are the SOLID design principles?",
        "answer": "**SOLID** is a set of five simple rules to keep your code clean and easy to change. They help make sure that changing one part of your code won't accidentally break everything else.",
        "expanded_answer": "Here is a simple look at the five principles:\n- **S**: One class should have only one job (Single Responsibility).\n- **O**: You should be able to add new features without changing old code (Open/Closed).\n- **L**: You should be able to swap a parent class with a child class without breaking anything (Liskov Substitution).\n- **I**: Don't force code to depend on methods it doesn't use (Interface Segregation).\n- **D**: Depend on general ideas rather than specific details (Dependency Inversion).",
        "category": "practices"
    },
    {
        "question": "What is technical debt in software development?",
        "answer": "**Technical debt** is like taking a shortcut when building something. It helps you finish fast today, but it makes your code messy. In the future, you will have to spend extra time cleaning it up before you can add new features.",
        "expanded_answer": "How technical debt accumulates:\n- You are in a rush to release a feature, so you write quick, messy code instead of clean, modular code.\n- The feature works, but the code is hard to read.\n- Next month, when you want to add another feature, you have to write more complex code around the messy code.\n- Eventually, the project becomes so slow to develop that you must stop to rewrite and clean up the mess (repaying the debt).",
        "category": "practices"
    },
    {
        "question": "What is Agile methodology and sprints?",
        "answer": "**Agile** is a way of building software in small, steady steps. Instead of building a whole car at once, you build a skateboard, then a bicycle, then a car. Sprints are short periods of time (usually 2 weeks) where the team focuses on finishing a small set of tasks.",
        "expanded_answer": "Key practices of Agile teams:\n- **Sprints**: Fixed periods of work (1-4 weeks) where the team plans, builds, and tests a small set of features.\n- **Daily Standup**: A quick 15-minute daily meeting to discuss what was done yesterday, what will be done today, and any problems.\n- **Retrospective**: A meeting at the end of a sprint to discuss what went well and what can be improved.",
        "category": "practices"
    },
    {
        "question": "What is the difference between REST and GraphQL APIs?",
        "answer": "It is like ordering food:\n- **REST**: Like ordering a fixed combo meal. You get a set plate, even if you don't want all the items.\n- **GraphQL**: Like a buffet where you can put exactly the items you want on your plate, avoiding any waste.",
        "expanded_answer": "Let's compare network queries:\n- **REST**: To show a user profile, you might have to make 3 requests: one for user info, one for post lists, and one for friend lists. This downloads unnecessary data.\n- **GraphQL**: You write a single query asking for `user { name, posts { title }, friends { avatar } }`. You get exactly those fields back in one single request, saving internet data.",
        "category": "systems"
    },
    {
        "question": "What is a deadlock in Operating Systems?",
        "answer": "A **deadlock** is like two polite people meeting in a narrow hallway. Neither will move forward until the other moves out of the way. Because they are both waiting for each other, they are stuck forever.",
        "expanded_answer": "For a deadlock to happen in a computer, four things must happen at once:\n1. **Mutual Exclusion**: Only one process can use a resource at a time.\n2. **Hold and Wait**: A process holds a resource while waiting for another one.\n3. **No Preemption**: A resource cannot be taken away from a process by force.\n4. **Circular Wait**: Process A waits for Process B, which waits for Process A.",
        "category": "systems"
    },
    {
        "question": "What is unit testing and code coverage?",
        "answer": "**Unit testing** is testing small, single pieces of your code (like a single function) to make sure they work. It is like testing lightbulbs individually before putting them in a lamp. Code coverage measures how much of your code is tested.",
        "expanded_answer": "Why unit testing is important:\n- **Safety**: When you change code, running your unit tests tells you instantly if you broke something else.\n- **Documentation**: Tests show other developers how your code is supposed to behave.\n- **Confidence**: It gives you peace of mind that your code works under different conditions (like empty inputs or errors).",
        "category": "practices"
    },
    {
        "question": "What is microservices architecture vs monolith?",
        "answer": "It is about structure:\n- **Monolith**: One giant, single machine that does everything.\n- **Microservices**: A bunch of small, separate robots that talk to each other. If one robot breaks, the others can keep working.",
        "expanded_answer": "A comparison of both architectures:\n- **Monolith**: Easy to build and deploy at first. But if one small part breaks (like the payment page), the entire website crashes.\n- **Microservices**: Harder to set up. But if the payment service breaks, users can still browse products and add them to their cart. Each service can also be written in a different programming language.",
        "category": "systems"
    },
    {
        "question": "How many years is a B.Tech (Bachelor of Technology) course / engineering degree?",
        "answer": "A **B.Tech** course is a college engineering program that takes **4 years** to complete. It is split into 8 parts called semesters.",
        "expanded_answer": "Here is what happens in each of the 4 years:\n- **Year 1**: General engineering sciences, mathematics, and basic physics/chemistry.\n- **Year 2**: Core subjects of your engineering branch (e.g. data structures for Computer Science).\n- **Year 3**: Advanced subjects, lab work, internships, and mini-projects.\n- **Year 4**: Major final project, choosing specializations, and campus placements for jobs.",
        "category": "general"
    },
    {
        "question": "What is the difference between B.Tech and B.E. (Bachelor of Engineering)?",
        "answer": "Both take **4 years** and are engineering degrees:\n- **B.Tech**: Focuses more on practical, hands-on work and tools.\n- **B.E.**: Focuses more on the science and theoretical math behind how things work.",
        "expanded_answer": "A deeper comparison:\n- **B.Tech**: Often offered by institutes that specialize in technology (like IITs). The syllabus changes quickly to match what companies are currently using.\n- **B.E.**: Often offered by traditional universities. The syllabus focuses more on classical math, engineering science, and design theories.\n- **Equivalency**: Both are equal when applying for jobs or master's degrees (M.Tech/MS).",
        "category": "general"
    },
    {
        "question": "What is Computer Science (CS) study?",
        "answer": "**Computer Science** is the study of how computers work, how they solve problems, and how to write instructions (programs) to make them do what we want.",
        "expanded_answer": "Here are the main areas of CS study:\n- **Algorithms**: Step-by-step instructions to solve problems efficiently.\n- **Software Engineering**: Building reliable, large-scale software systems.\n- **Systems**: How operating systems, databases, and network hardware work.\n- **Artificial Intelligence (AI)**: Teaching computers to learn, make decisions, and understand language.",
        "category": "general"
    },
    {
        "question": "What is the difference between Web Development and Mobile App Development?",
        "answer": "It is about where the application runs:\n- **Web Development**: Building websites that you open inside a browser (like Google Chrome).\n- **Mobile App Development**: Building apps that you download and install on your phone.",
        "expanded_answer": "Key details of both paths:\n- **Web Dev**: Divided into Front-End (what you see, using HTML/CSS/JS) and Back-End (databases and server logic, using Python/Node/Java).\n- **Mobile Dev**: Divided into iOS (Apple devices) and Android. Developers use Swift (iOS), Kotlin (Android), or cross-platform tools like Flutter or React Native to build once and run on both.",
        "category": "general"
    },
    {
        "question": "What is Object-Oriented Programming (OOP) paradigm and pillars?",
        "answer": "**OOP** is a way of writing code by grouping information and actions into neat containers called 'objects'. For example, a 'Car' object has properties (color, speed) and actions (drive, brake).",
        "expanded_answer": "OOP uses four key concepts (pillars):\n1. **Encapsulation**: Keeping data safe inside the object.\n2. **Inheritance**: Creating a child class that copies features from a parent class.\n3. **Polymorphism**: Allowing the same action to behave differently depending on the object.\n4. **Abstraction**: Hiding the complex background code and showing a simple interface.",
        "category": "practices"
    },
    {
        "question": "What is a Server (client-server architecture)?",
        "answer": "A **Server** is a computer that stays turned on all the time to share files, websites, or data with other computers (called clients) when they ask for it.",
        "expanded_answer": "How servers work:\n- When you visit a website (like google.com), your device (client) sends a request over the internet.\n- The website's server receives the request, finds the HTML and image files, and sends them back to your browser.\n- Servers are usually housed in massive data centers and have high-speed internet, backup power, and huge storage.",
        "category": "systems"
    }
]

# NLP Text Preprocessing
def preprocess_text(text):
    if not text:
        return ""
    # Lowercase
    text = text.lower()
    # Remove punctuation
    text = text.translate(str.maketrans('', '', string.punctuation))
    # Tokenize
    try:
        tokens = word_tokenize(text)
    except Exception:
        # Fallback split if nltk tokenizer is missing
        tokens = text.split()
    
    # Remove stopwords and lemmatize
    cleaned = []
    for token in tokens:
        if token not in stop_words:
            cleaned.append(lemmatizer.lemmatize(token))
            
    return " ".join(cleaned)

# Setup Cosine Similarity Matcher
def get_best_faq_match(user_query, category_filter=None):
    # Filter FAQs by category if specified
    filtered_faqs = FAQ_DATA
    if category_filter and category_filter in ['general', 'systems', 'practices']:
        filtered_faqs = [faq for faq in FAQ_DATA if faq['category'] == category_filter]
        
    if not filtered_faqs:
        return None, 0.0
        
    # Preprocess corpus
    corpus = [preprocess_text(faq['question']) for faq in filtered_faqs]
    preprocessed_query = preprocess_text(user_query)
    
    if not preprocessed_query:
        return None, 0.0
        
    # Append query to corpus for vectorization
    corpus.append(preprocessed_query)
    
    # TF-IDF Vectorization
    try:
        vectorizer = TfidfVectorizer()
        tfidf_matrix = vectorizer.fit_transform(corpus)
        
        # Calculate Cosine Similarity between user query (last item) and corpus FAQ questions
        query_vector = tfidf_matrix[-1]
        faq_vectors = tfidf_matrix[:-1]
        
        similarities = cosine_similarity(query_vector, faq_vectors)[0]
        
        # Get best match
        best_idx = similarities.argmax()
        best_score = similarities[best_idx]
        
        return filtered_faqs[best_idx], best_score
    except Exception as e:
        print(f"Similarity matching error: {e}")
        return None, 0.0

# Dynamic LLM API Fallbacks via raw HTTP requests
def generate_gemini_response(api_key, messages, persona):
    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key={api_key}"
    
    # Prepare system instruction based on category/persona
    system_instruction = "You are DevQA, an expert chatbot answering developer and engineering FAQs. Provide accurate, structured, and helpful responses in markdown format. Theme is soft pastel alabaster."
    if persona == 'systems':
        system_instruction += " Focus particularly on system design, database schemas, architectural patterns, and scalability aspects."
    elif persona == 'practices':
        system_instruction += " Focus particularly on software engineering practices, testing strategies, agile project management, and clean code principles."

    # Map role names
    contents = []
    for msg in messages:
        if msg.get('role') in ['user', 'assistant']:
            contents.append({
                "role": "user" if msg['role'] == 'user' else "model",
                "parts": [{"text": msg['content']}]
            })
            
    payload = {
        "contents": contents,
        "systemInstruction": {
            "parts": [{"text": system_instruction}]
        },
        "generationConfig": {
            "maxOutputTokens": 1000
        }
    }
    
    try:
        req = urllib.request.Request(
            url, 
            data=json.dumps(payload).encode('utf-8'),
            headers={'Content-Type': 'application/json'},
            method='POST'
        )
        with urllib.request.urlopen(req, timeout=10) as response:
            res_data = json.loads(response.read().decode('utf-8'))
            return res_data['candidates'][0]['content']['parts'][0]['text']
    except Exception as e:
        print(f"Gemini API urllib error: {e}")
        return None

def generate_openai_response(api_key, messages, persona):
    url = "https://api.openai.com/v1/chat/completions"
    
    system_instruction = "You are DevQA, an expert chatbot answering developer and engineering FAQs. Provide accurate, structured, and helpful responses in markdown format. Theme is soft pastel alabaster."
    if persona == 'systems':
        system_instruction += " Focus particularly on system design, database schemas, architectural patterns, and scalability aspects."
    elif persona == 'practices':
        system_instruction += " Focus particularly on software engineering practices, testing strategies, agile project management, and clean code principles."

    openai_messages = [{"role": "system", "content": system_instruction}]
    for msg in messages:
        if msg.get('role') in ['user', 'assistant']:
            openai_messages.append({
                "role": msg['role'],
                "content": msg['content']
            })
            
    payload = {
        "model": "gpt-4o-mini",
        "messages": openai_messages,
        "max_tokens": 800
    }
    
    try:
        req = urllib.request.Request(
            url,
            data=json.dumps(payload).encode('utf-8'),
            headers={
                'Content-Type': 'application/json',
                'Authorization': f'Bearer {api_key}'
            },
            method='POST'
        )
        with urllib.request.urlopen(req, timeout=10) as response:
            res_data = json.loads(response.read().decode('utf-8'))
            return res_data['choices'][0]['message']['content']
    except Exception as e:
        print(f"OpenAI API urllib error: {e}")
        return None

# simulated responses for non-matching questions when offline
SIMULATED_PERSONA_FALLBACKS = {
    "general": [
        "I analyzed your query, but it didn't closely match our local developer FAQs. \n\nTo unlock global search capabilities, add a Gemini or OpenAI API Key in the configurations panel.\n\nMeanwhile, feel free to ask about: **Git**, **CI/CD**, **APIs**, or **compilers**!",
        "That's an interesting engineering query! While I couldn't match that exact developer FAQ, you can ask me basic questions like 'What is Git?' or 'Explain compilers vs interpreters' to get instant pre-programmed answers."
    ],
    "systems": [
        "System architecture query logged. No direct similarity match found in our local systems FAQ catalog.\n\nTry checking our entries for: **SQL vs NoSQL**, **Docker containers**, **MVC architectural patterns**, or **OS Deadlocks**.",
        "Your system design request falls outside our pre-programmed FAQ indices. Set up your API key to let the LLM answer directly, or ask me: 'What is MVC?' or 'Explain SQL databases'."
    ],
    "practices": [
        "Software practice query received. I couldn't find a direct unit-test or workflow match in the local FAQ base.\n\nTry querying about: **clean code**, **SOLID principles**, **technical debt**, or **Agile sprints**.",
        "That software development process question doesn't match our local index. Try asking: 'What are SOLID principles?' or 'Explain technical debt'."
    ]
}

# Routes
@app.route('/')
def serve_index():
    return send_from_directory(app.static_folder, 'index.html')

@app.route('/<path:path>')
def serve_static(path):
    return send_from_directory(app.static_folder, path)

@app.route('/api/health', methods=['GET'])
def health():
    return jsonify({
        "status": "online",
        "timestamp": nltk.timestamp() if hasattr(nltk, 'timestamp') else "active",
        "apiKeysDetected": {
            "gemini": bool(os.environ.get("GEMINI_API_KEY")),
            "openai": bool(os.environ.get("OPENAI_API_KEY"))
        },
        "engineMode": "Python NLP Engine"
    })

@app.route('/api/chat', methods=['POST'])
def chat():
    data = request.json or {}
    messages = data.get("messages", [])
    persona = data.get("persona", "general") # matches categories: general, systems, practices
    api_key_gemini = data.get("apiKeyGemini") or os.environ.get("GEMINI_API_KEY")
    api_key_openai = data.get("apiKeyOpenAI") or os.environ.get("OPENAI_API_KEY")

    if not messages:
        return jsonify({"error": "No messages provided"}), 400

    user_prompt = messages[-1]["content"]

    # Detect if the user is asking to expand on the previous answer
    is_expansion_request = False
    expansion_triggers = [
        'explain more', 'tell me more', 'describe in detail', 'elaborate', 
        'explain further', 'more detail', 'go deeper', 'explain this', 
        'describe this', 'more details', 'give details', 'can you elaborate'
    ]
    
    clean_prompt = user_prompt.lower().strip()
    if any(trigger in clean_prompt for trigger in expansion_triggers) or clean_prompt in ['more', 'expand', 'detail', 'explain', 'describe', 'details']:
        is_expansion_request = True

    if is_expansion_request:
        last_matched_faq = None
        # Loop backwards through context history to find the last matched FAQ answer
        for msg in reversed(messages[:-1]):
            content = msg.get('content', '')
            if msg.get('role') == 'assistant' and "FAQ Match Found" in content:
                # Find which FAQ matches this answer content
                for faq in FAQ_DATA:
                    # Clean markdown and whitespace to compare correctly
                    clean_faq_ans = faq['answer'].replace('*', '').replace('\n', ' ').strip().lower()
                    clean_msg_content = content.replace('*', '').replace('\n', ' ').strip().lower()
                    if clean_faq_ans in clean_msg_content or clean_msg_content.endswith(clean_faq_ans):
                        last_matched_faq = faq
                        break
                if last_matched_faq:
                    break
        
        if last_matched_faq:
            return jsonify({
                "response": f"### Detailed Description: {last_matched_faq['question']}\n\n{last_matched_faq['expanded_answer']}",
                "engine": f"NLP Expansion Engine ({persona})",
                "timestamp": "now"
            })

    # 1. Try NLTK + TF-IDF Cosine Similarity FAQ Matching
    best_match, score = get_best_faq_match(user_prompt, category_filter=persona)
    print(f"[NLP Match] Score: {score:.4f} for prompt: '{user_prompt}'")
    
    # If we have a confident match (score > 0.25), return the FAQ answer
    if score > 0.25 and best_match:
        return jsonify({
            "response": f"### FAQ Match Found (Confidence: {score:.2f})\n\n{best_match['answer']}",
            "engine": f"NLTK Match Engine ({persona})",
            "timestamp": "now"
        })

    # 2. Try Gemini API if key is present
    if api_key_gemini:
        bot_response = generate_gemini_response(api_key_gemini, messages, persona)
        if bot_response:
            return jsonify({
                "response": bot_response,
                "engine": "Gemini 1.5 Flash (Fallback)",
                "timestamp": "now"
            })

    # 3. Try OpenAI API if key is present
    if api_key_openai:
        bot_response = generate_openai_response(api_key_openai, messages, persona)
        if bot_response:
            return jsonify({
                "response": bot_response,
                "engine": "GPT-4o Mini (Fallback)",
                "timestamp": "now"
            })

    # 4. Fallback to Simulated FAQ chatbot
    import random
    fallbacks = SIMULATED_PERSONA_FALLBACKS.get(persona, SIMULATED_PERSONA_FALLBACKS["general"])
    response_text = random.choice(fallbacks)
    return jsonify({
        "response": response_text,
        "engine": "Simulated FAQ Fallback",
        "timestamp": "now"
    })

if __name__ == "__main__":
    PORT = int(os.environ.get("PORT", 5001))
    print(f"====================================================")
    print(f" DevQA NLP Python Server running at http://localhost:{PORT}")
    print(f"====================================================")
    app.run(host="0.0.0.0", port=PORT, debug=False)
