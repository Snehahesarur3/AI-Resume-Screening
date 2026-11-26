"""Skill taxonomy and dictionary-based skill extraction.

Each canonical skill has a category and a list of aliases. Matching is done with
boundary-aware regular expressions so that "Java" does not match inside
"JavaScript" and tokens such as "C++", "C#" and ".NET" are handled correctly.
"""
from __future__ import annotations

import re
from functools import lru_cache

# canonical name -> (category, [aliases])
SKILL_TAXONOMY: dict[str, tuple[str, list[str]]] = {
    # Programming languages
    "Java": ("language", ["java", "core java", "java se", "java 8", "java 11", "java 17"]),
    "Python": ("language", ["python", "python3", "python 3"]),
    "JavaScript": ("language", ["javascript", "js", "es6", "ecmascript"]),
    "TypeScript": ("language", ["typescript", "ts"]),
    "C": ("language", ["c language", "c programming", "ansi c"]),
    "C++": ("language", ["c++", "cpp"]),
    "C#": ("language", ["c#", "csharp", "c sharp"]),
    "Go": ("language", ["golang", "go lang"]),
    "Rust": ("language", ["rust"]),
    "Kotlin": ("language", ["kotlin"]),
    "Swift": ("language", ["swift"]),
    "PHP": ("language", ["php"]),
    "Ruby": ("language", ["ruby"]),
    "Scala": ("language", ["scala"]),
    "R": ("language", ["r programming", "r language", "rstudio"]),
    "SQL": ("language", ["sql", "pl/sql", "t-sql", "plsql", "tsql"]),
    "Bash": ("language", ["bash", "shell scripting", "shell script"]),
    "HTML": ("language", ["html", "html5"]),
    "CSS": ("language", ["css", "css3"]),
    "Dart": ("language", ["dart"]),
    "MATLAB": ("language", ["matlab"]),
    # Frameworks / libraries
    "Spring Boot": ("framework", ["spring boot", "springboot"]),
    "Spring": ("framework", ["spring framework", "spring mvc", "spring"]),
    "Hibernate": ("framework", ["hibernate", "jpa"]),
    "React.js": ("framework", ["react", "react.js", "reactjs", "react js"]),
    "Angular": ("framework", ["angular", "angularjs", "angular.js"]),
    "Vue.js": ("framework", ["vue", "vue.js", "vuejs"]),
    "Next.js": ("framework", ["next.js", "nextjs"]),
    "Node.js": ("framework", ["node.js", "nodejs", "node js", "node"]),
    "Express.js": ("framework", ["express.js", "expressjs", "express"]),
    "Django": ("framework", ["django"]),
    "Flask": ("framework", ["flask"]),
    "FastAPI": ("framework", ["fastapi", "fast api"]),
    ".NET": ("framework", [".net", "dotnet", "asp.net", ".net core", "asp.net core"]),
    "Laravel": ("framework", ["laravel"]),
    "Ruby on Rails": ("framework", ["ruby on rails", "rails"]),
    "Flutter": ("framework", ["flutter"]),
    "React Native": ("framework", ["react native"]),
    "Bootstrap": ("framework", ["bootstrap"]),
    "Tailwind CSS": ("framework", ["tailwind", "tailwindcss", "tailwind css"]),
    "jQuery": ("framework", ["jquery"]),
    "Redux": ("framework", ["redux"]),
    "TensorFlow": ("framework", ["tensorflow"]),
    "PyTorch": ("framework", ["pytorch", "torch"]),
    "Keras": ("framework", ["keras"]),
    "Scikit-learn": ("framework", ["scikit-learn", "sklearn", "scikit learn"]),
    "Pandas": ("framework", ["pandas"]),
    "NumPy": ("framework", ["numpy"]),
    "Microservices": ("framework", ["microservices", "microservice architecture"]),
    "REST API": ("framework", ["rest api", "restful api", "rest apis", "restful services", "restful", "rest"]),
    "GraphQL": ("framework", ["graphql"]),
    "JUnit": ("framework", ["junit"]),
    "Selenium": ("framework", ["selenium"]),
    # Databases
    "MySQL": ("database", ["mysql"]),
    "PostgreSQL": ("database", ["postgresql", "postgres"]),
    "Oracle": ("database", ["oracle", "oracle db", "oracle database"]),
    "SQL Server": ("database", ["sql server", "mssql", "ms sql"]),
    "MongoDB": ("database", ["mongodb", "mongo"]),
    "Redis": ("database", ["redis"]),
    "SQLite": ("database", ["sqlite"]),
    "Cassandra": ("database", ["cassandra"]),
    "Elasticsearch": ("database", ["elasticsearch", "elastic search"]),
    "DynamoDB": ("database", ["dynamodb"]),
    "Firebase": ("database", ["firebase", "firestore"]),
    # Cloud / DevOps / tools
    "AWS": ("cloud", ["aws", "amazon web services", "ec2", "s3", "lambda"]),
    "Azure": ("cloud", ["azure", "microsoft azure"]),
    "GCP": ("cloud", ["gcp", "google cloud", "google cloud platform"]),
    "Docker": ("devops", ["docker"]),
    "Kubernetes": ("devops", ["kubernetes", "k8s"]),
    "Jenkins": ("devops", ["jenkins"]),
    "CI/CD": ("devops", ["ci/cd", "cicd", "continuous integration", "github actions", "gitlab ci"]),
    "Terraform": ("devops", ["terraform"]),
    "Linux": ("devops", ["linux", "unix", "ubuntu"]),
    "Git": ("tool", ["git", "github", "gitlab", "bitbucket"]),
    "Maven": ("tool", ["maven"]),
    "Gradle": ("tool", ["gradle"]),
    "Jira": ("tool", ["jira"]),
    "Postman": ("tool", ["postman"]),
    "Kafka": ("tool", ["kafka", "apache kafka"]),
    "RabbitMQ": ("tool", ["rabbitmq"]),
    "Tableau": ("tool", ["tableau"]),
    "Power BI": ("tool", ["power bi", "powerbi"]),
    "Excel": ("tool", ["excel", "ms excel", "microsoft excel"]),
    "Figma": ("tool", ["figma"]),
    # Data / AI concepts
    "Machine Learning": ("data", ["machine learning", "ml"]),
    "Deep Learning": ("data", ["deep learning"]),
    "NLP": ("data", ["nlp", "natural language processing"]),
    "Computer Vision": ("data", ["computer vision", "opencv"]),
    "Data Analysis": ("data", ["data analysis", "data analytics"]),
    "Statistics": ("data", ["statistics", "statistical analysis"]),
    "Spark": ("data", ["spark", "apache spark", "pyspark"]),
    "Hadoop": ("data", ["hadoop"]),
    # Practices
    "Agile": ("practice", ["agile", "scrum", "kanban"]),
    "OOP": ("practice", ["oop", "object oriented programming", "object-oriented programming", "oops"]),
    "Data Structures": ("practice", ["data structures", "algorithms", "dsa"]),
    "Unit Testing": ("practice", ["unit testing", "tdd", "test driven development"]),
    "System Design": ("practice", ["system design"]),
}

# Aliases too ambiguous to match in free text (only matched inside a skills section).
_AMBIGUOUS = {"go", "r", "c", "rest", "node", "express", "spring", "swift", "rust", "dart", "ts", "js", "ml",
              "lambda", "s3", "torch", "rails", "oracle", "excel", "git", "agile"}


def _alias_pattern(alias: str) -> str:
    escaped = re.escape(alias).replace(r"\ ", r"[\s\-]+")
    return rf"(?<![A-Za-z0-9+#.]){escaped}(?![A-Za-z0-9+#]|\.[A-Za-z0-9])"


@lru_cache(maxsize=1)
def _compiled() -> list[tuple[str, str, re.Pattern, re.Pattern | None]]:
    """Compiled patterns, ordered so skills with longer aliases are tried first
    ("React Native" before "React.js", "Spring Boot" before "Spring")."""
    out = []
    for canonical, (category, aliases) in SKILL_TAXONOMY.items():
        all_aliases = sorted({canonical.lower(), *aliases}, key=len, reverse=True)
        safe = [a for a in all_aliases if a not in _AMBIGUOUS]
        strict = re.compile("|".join(_alias_pattern(a) for a in safe), re.IGNORECASE) if safe else None
        loose = re.compile("|".join(_alias_pattern(a) for a in all_aliases), re.IGNORECASE)
        out.append((len(all_aliases[0]), canonical, category, loose, strict))
    out.sort(key=lambda t: -t[0])
    return [t[1:] for t in out]


_LOOKUP: dict[str, str] = {}
for _canon, (_cat, _aliases) in SKILL_TAXONOMY.items():
    _LOOKUP[_canon.lower()] = _canon
    for _a in _aliases:
        _LOOKUP.setdefault(_a.lower(), _canon)


def normalize_skill(name: str) -> str:
    """Return the canonical skill name if known, otherwise a tidied version of the input."""
    key = re.sub(r"\s+", " ", name.strip().lower())
    return _LOOKUP.get(key, name.strip())


def skill_category(name: str) -> str:
    canon = normalize_skill(name)
    return SKILL_TAXONOMY.get(canon, ("other", []))[0]


def extract_skills(text: str, skills_section: str | None = None) -> dict[str, str]:
    """Extract canonical skills -> category.

    Ambiguous aliases (``go``, ``r``, ``rest`` …) are only accepted when they appear in
    the explicit skills section, to avoid false positives in prose."""
    found: dict[str, str] = {}
    section = skills_section or ""
    # Pass 1: unambiguous aliases anywhere. Each match is masked out so a longer skill
    # ("Spring Boot") doesn't also count as a shorter one ("Spring") from the same words.
    for canonical, category, _, strict in _compiled():
        if strict is not None and strict.search(text):
            found[canonical] = category
            text = strict.sub(" ", text)
            section = strict.sub(" ", section)
    # Pass 2: ambiguous aliases ("Go", "R", "REST") only inside the skills section.
    if section.strip():
        for canonical, category, loose, _ in _compiled():
            if canonical not in found and loose.search(section):
                found[canonical] = category
                section = loose.sub(" ", section)
    return found


def text_mentions_skill(text: str, skill: str) -> bool:
    """True if the free-text mentions the given (possibly non-taxonomy) skill."""
    canon = normalize_skill(skill)
    if canon in SKILL_TAXONOMY:
        _, aliases = SKILL_TAXONOMY[canon]
        alias_list = sorted({canon.lower(), *aliases} - _AMBIGUOUS, key=len, reverse=True)
        if not alias_list:
            return False
    else:
        alias_list = [canon.lower()]
    pattern = "|".join(_alias_pattern(a) for a in alias_list)
    return re.search(pattern, text, re.IGNORECASE) is not None
