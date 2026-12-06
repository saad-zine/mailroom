"""LLM agents (base code, adapted).

Changes vs the base:
- Construction is lazy and guarded: if GROQ_API_KEY / GOOGLE_API_KEY are
  missing, the LLM chains are None instead of raising at import time.
  `available` reports whether the real LLM chains exist. Callers must
  NOT silently substitute fake behaviour when a chain is None — in live
  mode they raise a clear setup error instead (see agent/nodes.py).
- Embeddings / Chroma are only built when GOOGLE_API_KEY is set; otherwise
  the RAG chain is None and the workflow uses the keyword retriever over
  the real KB (app/kb.py) — real retrieval, just not vector search.
- Model is openai/gpt-oss-20b (Groq). The base used llama-3.3-70b-versatile,
  which Groq decommissioned — it now returns 404 model_not_found, so the
  model was switched (verified 2026-11-25 via the custom.groq connector:
  gpt-oss-20b returns clean structured JSON for the categorize and writer
  agents).
"""
import os

from langchain_core.prompts import ChatPromptTemplate, MessagesPlaceholder, PromptTemplate
from langchain_core.output_parsers import StrOutputParser
from langchain_core.runnables import RunnablePassthrough

from .structure_outputs import (
    CategorizeEmailOutput, ProofReaderOutput, RAGQueriesOutput, WriterOutput,
)
from .prompts import (
    CATEGORIZE_EMAIL_PROMPT, EMAIL_PROOFREADER_PROMPT, EMAIL_WRITER_PROMPT,
    GENERATE_RAG_ANSWER_PROMPT, GENERATE_RAG_QUERIES_PROMPT,
)
from .usage import UsageTracker


class Agents:
    def __init__(self, chroma_dir="db"):
        self.available = False
        self.categorize_email = None
        self.design_rag_queries = None
        self.generate_rag_answer = None
        self.email_writer = None
        self.email_proofreader = None
        groq_key = os.environ.get("GROQ_API_KEY", "").strip()
        google_key = os.environ.get("GOOGLE_API_KEY", "").strip()
        if not groq_key:
            print("[agents] GROQ_API_KEY not set — the LLM agents cannot run. "
                  "Set GROQ_API_KEY (free at console.groq.com) to use Mailroom.")
            return
        try:
            from langchain_groq import ChatGroq
            # The tracker is attached to every chain so graph_runner can
            # record real tokens per email. Attach it AFTER building the
            # chain: with_config on the bare model is dropped by
            # with_structured_output.
            #
            # method="json_schema", strict=True: Groq's tool-calling path
            # intermittently returns a tool name prefixed with "functions.",
            # which the parser rejects ("Unknown tool type"). Best-effort
            # JSON schema made gpt-oss-20b echo the schema instead of an
            # instance; strict mode constrains decoding to the schema
            # (verified 2026-12-06).
            tracker = UsageTracker()
            llama = ChatGroq(model_name="openai/gpt-oss-20b", temperature=0.1)

            email_category_prompt = PromptTemplate(
                template=CATEGORIZE_EMAIL_PROMPT, input_variables=["email"])
            self.categorize_email = (
                email_category_prompt | llama.with_structured_output(
                    CategorizeEmailOutput, method="json_schema", strict=True)
            ).with_config({"callbacks": [tracker]})

            generate_query_prompt = PromptTemplate(
                template=GENERATE_RAG_QUERIES_PROMPT, input_variables=["email"])
            self.design_rag_queries = (
                generate_query_prompt | llama.with_structured_output(
                    RAGQueriesOutput, method="json_schema", strict=True)
            ).with_config({"callbacks": [tracker]})

            writer_prompt = ChatPromptTemplate.from_messages([
                ("system", EMAIL_WRITER_PROMPT),
                MessagesPlaceholder("history"),
                ("human", "{email_information}"),
            ])
            self.email_writer = (
                writer_prompt | llama.with_structured_output(
                    WriterOutput, method="json_schema", strict=True)
            ).with_config({"callbacks": [tracker]})

            proofreader_prompt = PromptTemplate(
                template=EMAIL_PROOFREADER_PROMPT,
                input_variables=["initial_email", "generated_email"])
            self.email_proofreader = (
                proofreader_prompt | llama.with_structured_output(
                    ProofReaderOutput, method="json_schema", strict=True)
            ).with_config({"callbacks": [tracker]})

            # RAG chain: Chroma + Gemini embeddings when a Google key exists.
            if google_key and os.path.isdir(chroma_dir):
                from langchain_google_genai import GoogleGenerativeAIEmbeddings
                from langchain_chroma import Chroma
                embeddings = GoogleGenerativeAIEmbeddings(model="models/text-embedding-004")
                vectorstore = Chroma(persist_directory=chroma_dir,
                                     embedding_function=embeddings)
                retriever = vectorstore.as_retriever(search_kwargs={"k": 3})
                qa_prompt = ChatPromptTemplate.from_template(GENERATE_RAG_ANSWER_PROMPT)
                self.generate_rag_answer = (
                    {"context": retriever, "question": RunnablePassthrough()}
                    | qa_prompt | llama | StrOutputParser()
                ).with_config({"callbacks": [tracker]})
            else:
                print("[agents] no Gemini key / no Chroma store — RAG uses "
                      "the keyword retriever over the real KB instead.")
            self.available = True
        except Exception as e:
            print(f"[agents] failed to initialise LLM agents: {e}")
            self.available = False
