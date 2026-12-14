export type LatexTemplate = { id: string; name: string; description: string; source: string };

const article = String.raw`\documentclass[11pt]{article}
\usepackage{amsmath}
\usepackage{amssymb}
\usepackage{booktabs}

\title{On the Shape of a Simple Quadratic}
\author{Ada Lovelace}
\date{\today}

\begin{document}
\maketitle

\begin{abstract}
This short note revisits the quadratic formula, packages Euler's
identity beside it, and records a handful of values in a table. It is
meant as a clean starting point: title, abstract, sections, inline and
display mathematics, a list, and a booktabs table.
\end{abstract}

\section{Introduction}
A \textbf{quadratic} equation has the form $ax^2 + bx + c = 0$ with
$a \neq 0$. Its solutions are classical, yet they are worth writing
down once, carefully.\footnote{The same formula appears in every
algebra textbook; here it is simply the occasion for a display.}

The famous identity $e^{i\pi} + 1 = 0$ links five fundamental
constants. Euler's identity can be read as a single display:

\[
  e^{i\pi} + 1 = 0.
\]

\section{The Quadratic Formula}
Completing the square in $ax^2 + bx + c = 0$ gives the two roots
directly:

\begin{equation}
  x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}
\end{equation}

The \emph{discriminant} $\Delta = b^2 - 4ac$ decides what kind of
roots to expect:

\begin{itemize}
  \item If $\Delta > 0$, there are two distinct real roots.
  \item If $\Delta = 0$, there is one repeated real root.
  \item If $\Delta < 0$, the roots form a complex conjugate pair.
\end{itemize}

\subsection{A Small Table}
Table~1 records the discriminant for a few choices of coefficients.

\begin{table}[h]
\centering
\begin{tabular}{lrr}
\toprule
Case & $(a, b, c)$ & $\Delta$ \\
\midrule
Simple & $(1, 0, -1)$ & $4$ \\
Shifted & $(1, 2, 1)$ & $0$ \\
Complex & $(1, 0, 1)$ & $-4$ \\
\bottomrule
\end{tabular}
\caption{Discriminants for three sample quadratics.}
\end{table}

\section{Closing}
Everything above follows from completing the square, so the formula
is best remembered as a procedure rather than a string of symbols.
A fuller treatment is available from the \href{https://example.org}{example archive}.

\end{document}
`;

const homework = String.raw`\documentclass[11pt]{article}
\usepackage{amsmath}
\usepackage{amssymb}

\title{Problem Set 3}
\author{Mathematics 101}
\date{\today}

\begin{document}
\maketitle

\section*{Instructions}
Answer every problem. Show your working, and state any theorem you
use by name.

\section{Problem 1}
Evaluate the limit $\lim_{x \to 0} \frac{\sin x}{x}$ and justify each
step you take.

\begin{enumerate}
  \item[(a)] Rewrite the expression using a known limit.
  \item[(b)] Explain why direct substitution is not enough.
\end{enumerate}

\section{Problem 2}
Prove the following identity for all real $x$:

\begin{align*}
  (x + y)^2 &= x^2 + 2xy + y^2 \\
  (x - y)^2 &= x^2 - 2xy + y^2
\end{align*}

\begin{theorem}[Difference of Squares]
For all real numbers $a$ and $b$, $a^2 - b^2 = (a - b)(a + b)$.
\end{theorem}

\begin{proof}
Expand the right-hand side: $(a - b)(a + b) = a^2 + ab - ab - b^2
= a^2 - b^2$, as required.
\end{proof}

\section{Problem 3}
Find all real solutions of $x^2 - 5x + 6 = 0$ by factoring, and check
your answers by substitution.

\end{document}
`;

const letter = String.raw`\documentclass[11pt]{letter}
\usepackage{amsmath}

\signature{Ada Lovelace}
\address{12 Analytical Row \\ London}

\begin{document}

\begin{letter}{The Editor \\ Journal of Computation \\ 1 Fleet Street \\ London}
\opening{Dear Editor,}

I am writing to submit the enclosed manuscript for consideration.
It develops a short method for evaluating sums of the form
$\sum_{k=1}^{n} k^2$ in closed form:

\[
  \sum_{k=1}^{n} k^2 = \frac{n(n + 1)(2n + 1)}{6}.
\]

The main points are:

\begin{itemize}
  \item a direct induction proof, included in full;
  \item a short table of values for the first few cases;
  \item remarks on related power sums.
\end{itemize}

I would be grateful for the opportunity to revise the manuscript in
light of the referees' comments. Thank you for your time.

\closing{Yours faithfully,\\[2pt] Ada Lovelace}
\end{letter}

\end{document}
`;

const cv = String.raw`\documentclass[11pt]{article}
\usepackage{booktabs}

\title{Ada Lovelace}
\author{Analyst and Computer Programmer}
\date{\today}

\begin{document}
\maketitle

\section*{Profile}
Mathematician working on symbolic computation and the analytical
engine. Interested in algorithms that can be stated precisely and
checked mechanically.

\section*{Experience}
\begin{description}
  \item[1842--1843] Notes on the Analytical Engine.
  Translated and expanded a memoir on the engine, adding a method
  for computing Bernoulli numbers.
  \item[1835--1842] Mathematical studies.
  Private study in calculus and algebra under Augustus De Morgan.
\end{description}

\section*{Skills}
\begin{itemize}
  \item Symbolic algebra and series manipulation.
  \item Algorithm design for difference and analytical engines.
  \item Technical writing in English, French, and Italian.
\end{itemize}

\section*{Selected Results}
\begin{center}
\begin{tabular}{lr}
\toprule
Sum & Closed form \\
\midrule
$\sum_{k=1}^{n} k$ & $\frac{n(n + 1)}{2}$ \\
$\sum_{k=1}^{n} k^2$ & $\frac{n(n + 1)(2n + 1)}{6}$ \\
\bottomrule
\end{tabular}
\end{center}

\end{document}
`;

export const TEMPLATES: LatexTemplate[] = [
  {
    id: 'article',
    name: 'Article',
    description: 'Title, abstract, sections, display equations, a list, and a booktabs table.',
    source: article,
  },
  {
    id: 'homework',
    name: 'Homework / problem set',
    description: 'Numbered problems, aligned equations, and a theorem with proof.',
    source: homework,
  },
  {
    id: 'letter',
    name: 'Letter',
    description: 'Business letter with opening, closing, and a display equation.',
    source: letter,
  },
  {
    id: 'cv',
    name: 'CV',
    description: 'Compact curriculum vitae with a description list and a results table.',
    source: cv,
  },
];
