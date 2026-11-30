"""Curated coding problem bank builder with 22+ unique problems and verified visible+hidden test cases per topic."""

import hashlib
import json
import math
from typing import Any, Callable, Dict, List, Tuple


def compute_fingerprint(text: str) -> str:
    normalized = " ".join(text.lower().split())
    return hashlib.sha256(normalized.encode("utf-8")).hexdigest()


def _parse_ints(stdin_str: str) -> List[int]:
    return [int(x) for x in stdin_str.strip().split()]


# ---------------------------------------------------------------------------
# Library of 30+ real algorithmic problem specs with exact Python solvers
# Every test case's expected_output is computed directly from the solver!
# ---------------------------------------------------------------------------

def _solve_sum_1_to_n(s: str) -> str:
    n = int(s.strip())
    return str(n * (n + 1) // 2)

def _solve_factorial(s: str) -> str:
    n = int(s.strip())
    return str(math.factorial(n))

def _solve_is_prime(s: str) -> str:
    n = int(s.strip())
    if n < 2:
        return "NO"
    for d in range(2, int(math.isqrt(n)) + 1):
        if n % d == 0:
            return "NO"
    return "YES"

def _solve_reverse_number(s: str) -> str:
    n = int(s.strip())
    sign = -1 if n < 0 else 1
    rev = int(str(abs(n))[::-1])
    return str(sign * rev)

def _solve_digit_sum(s: str) -> str:
    n = abs(int(s.strip()))
    return str(sum(int(c) for c in str(n)))

def _solve_gcd_two(s: str) -> str:
    a, b = _parse_ints(s)[:2]
    return str(math.gcd(a, b))

def _solve_lcm_two(s: str) -> str:
    a, b = _parse_ints(s)[:2]
    return str(abs(a * b) // math.gcd(a, b)) if a and b else "0"

def _solve_fibonacci_n(s: str) -> str:
    n = int(s.strip())
    if n <= 1:
        return str(n)
    a, b = 0, 1
    for _ in range(2, n + 1):
        a, b = b, a + b
    return str(b)

def _solve_power_mod(s: str) -> str:
    a, b, m = _parse_ints(s)[:3]
    return str(pow(a, b, m))

def _solve_mult_table(s: str) -> str:
    n, k = _parse_ints(s)[:2]
    return " ".join(str(n * i) for i in range(1, k + 1))

def _solve_star_triangle(s: str) -> str:
    n = int(s.strip())
    return "\n".join("*" * i for i in range(1, n + 1))

def _solve_number_pyramid(s: str) -> str:
    n = int(s.strip())
    return "\n".join(" ".join(str(j) for j in range(1, i + 1)) for i in range(1, n + 1))

def _solve_array_max(s: str) -> str:
    vals = _parse_ints(s)
    arr = vals[1 : 1 + vals[0]]
    return str(max(arr))

def _solve_array_sum(s: str) -> str:
    vals = _parse_ints(s)
    arr = vals[1 : 1 + vals[0]]
    return str(sum(arr))

def _solve_array_reverse(s: str) -> str:
    vals = _parse_ints(s)
    arr = vals[1 : 1 + vals[0]]
    return " ".join(str(x) for x in reversed(arr))

def _solve_even_odd_count(s: str) -> str:
    vals = _parse_ints(s)
    arr = vals[1 : 1 + vals[0]]
    ev = sum(1 for x in arr if x % 2 == 0)
    od = len(arr) - ev
    return f"{ev} {od}"

def _solve_second_largest(s: str) -> str:
    vals = _parse_ints(s)
    arr = sorted(set(vals[1 : 1 + vals[0]]))
    return str(arr[-2]) if len(arr) >= 2 else "NONE"

def _solve_rotate_left_k(s: str) -> str:
    vals = _parse_ints(s)
    n, k = vals[0], vals[1]
    arr = vals[2 : 2 + n]
    k %= n
    res = arr[k:] + arr[:k]
    return " ".join(str(x) for x in res)

def _solve_kadane_max(s: str) -> str:
    vals = _parse_ints(s)
    arr = vals[1 : 1 + vals[0]]
    cur = best = arr[0]
    for x in arr[1:]:
        cur = max(x, cur + x)
        best = max(best, cur)
    return str(best)

def _solve_two_sum_exists(s: str) -> str:
    vals = _parse_ints(s)
    n, target = vals[0], vals[1]
    arr = vals[2 : 2 + n]
    seen = set()
    for x in arr:
        if target - x in seen:
            return "YES"
        seen.add(x)
    return "NO"

def _solve_matrix_sum(s: str) -> str:
    vals = _parse_ints(s)
    r, c = vals[0], vals[1]
    nums = vals[2 : 2 + r * c]
    return str(sum(nums))

def _solve_matrix_diag_sum(s: str) -> str:
    vals = _parse_ints(s)
    n = vals[0]
    nums = vals[1 : 1 + n * n]
    return str(sum(nums[i * n + i] for i in range(n)))

def _solve_count_vowels(s: str) -> str:
    line = s.strip()
    return str(sum(1 for ch in line.lower() if ch in "aeiou"))

def _solve_palindrome_str(s: str) -> str:
    w = s.strip().lower()
    return "YES" if w == w[::-1] else "NO"

def _solve_anagram_check(s: str) -> str:
    lines = [ln.strip().lower() for ln in s.strip().splitlines() if ln.strip()]
    a, b = lines[0], lines[1]
    return "YES" if sorted(a) == sorted(b) else "NO"

def _solve_char_freq_max(s: str) -> str:
    w = s.strip()
    counts: Dict[str, int] = {}
    for ch in w:
        counts[ch] = counts.get(ch, 0) + 1
    best_ch = sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))[0][0]
    return f"{best_ch} {counts[best_ch]}"

def _solve_linear_search(s: str) -> str:
    vals = _parse_ints(s)
    n, target = vals[0], vals[1]
    arr = vals[2 : 2 + n]
    for i, x in enumerate(arr):
        if x == target:
            return str(i)
    return "-1"

def _solve_binary_search(s: str) -> str:
    vals = _parse_ints(s)
    n, target = vals[0], vals[1]
    arr = vals[2 : 2 + n]
    l, r = 0, len(arr) - 1
    while l <= r:
        mid = l + (r - l) // 2
        if arr[mid] == target:
            return str(mid)
        if arr[mid] < target:
            l = mid + 1
        else:
            r = mid - 1
    return "-1"

def _solve_sort_ascending(s: str) -> str:
    vals = _parse_ints(s)
    arr = sorted(vals[1 : 1 + vals[0]])
    return " ".join(str(x) for x in arr)

def _solve_balanced_brackets(s: str) -> str:
    st = []
    pairs = {")": "(", "]": "[", "}": "{"}
    for ch in s.strip():
        if ch in "([{":
            st.append(ch)
        elif ch in pairs:
            if not st or st[-1] != pairs[ch]:
                return "NO"
            st.pop()
    return "YES" if not st else "NO"

def _solve_count_distinct(s: str) -> str:
    vals = _parse_ints(s)
    arr = vals[1 : 1 + vals[0]]
    return str(len(set(arr)))

def _solve_climb_stairs(s: str) -> str:
    n = int(s.strip())
    if n <= 2:
        return str(n)
    a, b = 1, 2
    for _ in range(3, n + 1):
        a, b = b, a + b
    return str(b)

def _solve_coin_greedy(s: str) -> str:
    amount = int(s.strip())
    coins = [25, 10, 5, 1]
    cnt = 0
    for c in coins:
        cnt += amount // c
        amount %= c
    return str(cnt)

def _solve_merge_two_sorted(s: str) -> str:
    vals = _parse_ints(s)
    n, m = vals[0], vals[1]
    a = vals[2 : 2 + n]
    b = vals[2 + n : 2 + n + m]
    return " ".join(str(x) for x in sorted(a + b))


def _starter(lang: str, hint: str) -> str:
    if lang == "Python":
        return f"import sys\n\ndef solve():\n    data = sys.stdin.read().strip()\n    # {hint}\n    print(data)\n\nif __name__ == '__main__':\n    solve()\n"
    if lang == "C":
        return f"#include <stdio.h>\n\nint main(void) {{\n    /* {hint} */\n    return 0;\n}}\n"
    return f"#include <iostream>\nusing namespace std;\n\nint main() {{\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    // {hint}\n    return 0;\n}}\n"


ARCHETYPES: List[Dict[str, Any]] = [
    {"key": "sum_n", "title": "Sum of First N Natural Numbers", "diff": "easy", "cat": "basics", "statement": "Given a positive integer N, compute the sum of all integers from 1 to N inclusive.", "in_fmt": "A single integer N (1 <= N <= 10^6).", "out_fmt": "Print a single integer representing 1 + 2 + ... + N.", "constraints": "1 <= N <= 10^6", "expl": "Sum of first 5 integers is 1+2+3+4+5 = 15.", "req": "Read N from standard input and print the exact integer sum.", "inputs": ["5", "10", "1", "100", "2500"], "solver": _solve_sum_1_to_n},
    {"key": "factorial", "title": "Compute Factorial of N", "diff": "easy", "cat": "recursion", "statement": "Given a non-negative integer N, calculate N! (the product of integers from 1 to N, with 0! = 1).", "in_fmt": "A single integer N (0 <= N <= 12).", "out_fmt": "Print N! as an integer.", "constraints": "0 <= N <= 12", "expl": "4! = 4 * 3 * 2 * 1 = 24.", "req": "Handle the base case 0! = 1 cleanly.", "inputs": ["4", "0", "1", "6", "10"], "solver": _solve_factorial},
    {"key": "prime_check", "title": "Prime Number Verification", "diff": "easy", "cat": "loops", "statement": "Given an integer N, print YES if N is a prime number, otherwise print NO.", "in_fmt": "A single integer N (1 <= N <= 10^7).", "out_fmt": "Print YES or NO.", "constraints": "1 <= N <= 10^7", "expl": "17 has no divisors other than 1 and 17, so output is YES.", "req": "Check divisibility up to sqrt(N) and handle N <= 1.", "inputs": ["17", "1", "4", "97", "100"], "solver": _solve_is_prime},
    {"key": "rev_num", "title": "Reverse Digits of an Integer", "diff": "easy", "cat": "loops", "statement": "Given a non-negative integer N, reverse its decimal digits and omit leading zeros in the reversed integer.", "in_fmt": "A single integer N (0 <= N <= 10^9).", "out_fmt": "Print the reversed integer.", "constraints": "0 <= N <= 10^9", "expl": "Reversing 1200 yields 21.", "req": "Extract digits via modulo 10 and integer division.", "inputs": ["1234", "1200", "5", "90807", "43210"], "solver": _solve_reverse_number},
    {"key": "digit_sum", "title": "Sum of Decimal Digits", "diff": "easy", "cat": "basics", "statement": "Given an integer N, compute the sum of all its decimal digits.", "in_fmt": "A single integer N (0 <= N <= 10^9).", "out_fmt": "Print the sum of digits.", "constraints": "0 <= N <= 10^9", "expl": "Digits of 459 sum to 4 + 5 + 9 = 18.", "req": "Accumulate digits cleanly without string/int mismatches.", "inputs": ["459", "0", "1001", "99999", "7352"], "solver": _solve_digit_sum},
    {"key": "gcd", "title": "Greatest Common Divisor (Euclidean GCD)", "diff": "easy", "cat": "functions", "statement": "Given two positive integers A and B, compute their Greatest Common Divisor (GCD).", "in_fmt": "Two space-separated integers A and B.", "out_fmt": "Print GCD(A, B).", "constraints": "1 <= A, B <= 10^9", "expl": "GCD(24, 36) = 12.", "req": "Use Euclid's remainder algorithm iteratively or recursively.", "inputs": ["24 36", "17 13", "48 18", "100 25", "81 54"], "solver": _solve_gcd_two},
    {"key": "lcm", "title": "Least Common Multiple (LCM)", "diff": "easy", "cat": "functions", "statement": "Given two positive integers A and B, compute their Least Common Multiple.", "in_fmt": "Two space-separated integers A and B.", "out_fmt": "Print LCM(A, B).", "constraints": "1 <= A, B <= 10^5", "expl": "LCM(6, 8) = 24.", "req": "Compute (A / GCD(A, B)) * B to prevent overflow.", "inputs": ["6 8", "5 7", "12 18", "9 9", "14 21"], "solver": _solve_lcm_two},
    {"key": "fib", "title": "Nth Fibonacci Number", "diff": "easy", "cat": "recursion", "statement": "Given N, print the Nth Fibonacci number where F(0) = 0, F(1) = 1, and F(n) = F(n-1) + F(n-2).", "in_fmt": "A single integer N (0 <= N <= 40).", "out_fmt": "Print F(N).", "constraints": "0 <= N <= 40", "expl": "F(6) = 8 (sequence: 0, 1, 1, 2, 3, 5, 8).", "req": "Use memoization or an iterative loop for O(N) performance.", "inputs": ["6", "0", "1", "10", "20"], "solver": _solve_fibonacci_n},
    {"key": "pow_mod", "title": "Modular Exponentiation", "diff": "medium", "cat": "recursion", "statement": "Given integers A, B, and M, compute (A^B) mod M efficiently.", "in_fmt": "Three space-separated integers A, B, M.", "out_fmt": "Print (A^B) % M.", "constraints": "1 <= A <= 10^6, 0 <= B <= 10^9, 2 <= M <= 10^9", "expl": "2^5 mod 13 = 32 mod 13 = 6.", "req": "Apply binary exponentiation in O(log B) time.", "inputs": ["2 5 13", "3 0 7", "5 3 100", "2 10 1000", "7 13 19"], "solver": _solve_power_mod},
    {"key": "mult_table", "title": "Multiplication Table Sequence", "diff": "easy", "cat": "loops", "statement": "Given integers N and K, print the first K multiples of N separated by single spaces.", "in_fmt": "Two space-separated integers N and K.", "out_fmt": "Print N*1 N*2 ... N*K on one line.", "constraints": "1 <= N <= 1000, 1 <= K <= 20", "expl": "For N=3, K=4 output is 3 6 9 12.", "req": "Avoid trailing extra whitespace errors.", "inputs": ["3 4", "5 5", "1 3", "9 6", "12 4"], "solver": _solve_mult_table},
    {"key": "star_tri", "title": "Left-Aligned Star Triangle Pattern", "diff": "easy", "cat": "patterns", "statement": "Given N, print N rows where row i (1-indexed) contains exactly i asterisk (*) characters.", "in_fmt": "A single integer N (1 <= N <= 15).", "out_fmt": "N lines forming the right triangle pattern.", "constraints": "1 <= N <= 15", "expl": "Row 1 has *, Row 2 has **, Row 3 has ***.", "req": "Use nested loops or string repetition.", "inputs": ["3", "1", "4", "5", "6"], "solver": _solve_star_triangle},
    {"key": "num_pyr", "title": "Incremental Number Triangle", "diff": "medium", "cat": "patterns", "statement": "Given N, print N rows where row i prints space-separated integers 1 through i.", "in_fmt": "A single integer N (1 <= N <= 15).", "out_fmt": "N lines of space-separated integers.", "constraints": "1 <= N <= 15", "expl": "For N=3: row 1 is '1', row 2 is '1 2', row 3 is '1 2 3'.", "req": "Print exact single spaces between numbers on each row.", "inputs": ["3", "1", "4", "5", "7"], "solver": _solve_number_pyramid},
    {"key": "arr_max", "title": "Maximum Element in an Array", "diff": "easy", "cat": "arrays", "statement": "Given N and an array of N integers, find and print the largest element.", "in_fmt": "First line: N. Second line: N space-separated integers.", "out_fmt": "Print the maximum integer.", "constraints": "1 <= N <= 10^5", "expl": "Among [4, 9, 2, 11, 6], the maximum is 11.", "req": "Initialize max with the first element to handle all-negative arrays.", "inputs": ["5\n4 9 2 11 6", "3\n-10 -3 -25", "1\n42", "6\n10 20 30 5 15 25", "4\n0 -1 0 1"], "solver": _solve_array_max},
    {"key": "arr_sum", "title": "Sum of Array Elements", "diff": "easy", "cat": "arrays", "statement": "Given N integers, compute and print their total sum.", "in_fmt": "First line: N. Second line: N space-separated integers.", "out_fmt": "Print the integer sum.", "constraints": "1 <= N <= 10^5", "expl": "Sum of [2, 4, 6] is 12.", "req": "Use 64-bit integer accumulation in C/C++.", "inputs": ["3\n2 4 6", "1\n-5", "5\n10 20 30 40 50", "4\n0 0 0 0", "5\n-1 2 -3 4 8"], "solver": _solve_array_sum},
    {"key": "arr_rev", "title": "Reverse an Array", "diff": "easy", "cat": "arrays", "statement": "Given N and an array of N integers, print the array in reverse order separated by spaces.", "in_fmt": "First line: N. Second line: N space-separated integers.", "out_fmt": "Print reversed elements separated by spaces.", "constraints": "1 <= N <= 10^5", "expl": "Reversing [1, 2, 3, 4] gives 4 3 2 1.", "req": "Swap elements using two pointers or iterate backward.", "inputs": ["4\n1 2 3 4", "1\n9", "5\n10 20 30 40 50", "3\n7 8 7", "6\n-1 0 1 2 3 4"], "solver": _solve_array_reverse},
    {"key": "even_odd", "title": "Count Even and Odd Array Elements", "diff": "easy", "cat": "arrays", "statement": "Given N integers, count how many are even and how many are odd.", "in_fmt": "First line: N. Second line: N integers.", "out_fmt": "Print two integers: even_count odd_count.", "constraints": "1 <= N <= 10^5", "expl": "[1, 2, 3, 4, 6] has 3 even and 2 odd numbers.", "req": "Use modulo 2 check for parity.", "inputs": ["5\n1 2 3 4 6", "3\n2 4 8", "4\n1 3 5 7", "1\n0", "6\n-2 -3 4 5 0 9"], "solver": _solve_even_odd_count},
    {"key": "second_max", "title": "Second Largest Distinct Element", "diff": "medium", "cat": "arrays", "statement": "Given N integers, find the second largest distinct value. Print NONE if fewer than 2 distinct values exist.", "in_fmt": "First line: N. Second line: N integers.", "out_fmt": "Print the second largest distinct integer or NONE.", "constraints": "1 <= N <= 10^5", "expl": "Distinct values in [5, 8, 8, 3] are {3, 5, 8}, so second largest is 5.", "req": "Track top1 and top2 cleanly in one O(N) pass.", "inputs": ["4\n5 8 8 3", "3\n7 7 7", "5\n10 20 30 40 50", "4\n-5 -2 -9 -2", "2\n100 99"], "solver": _solve_second_largest},
    {"key": "rot_left", "title": "Left Rotate Array by K Positions", "diff": "medium", "cat": "arrays", "statement": "Given N, K, and an array of N integers, rotate the array left by K steps.", "in_fmt": "First line: N K. Second line: N integers.", "out_fmt": "Print rotated array elements separated by spaces.", "constraints": "1 <= N <= 10^5, 0 <= K <= 10^9", "expl": "Rotating [1, 2, 3, 4, 5] left by 2 yields 3 4 5 1 2.", "req": "Reduce K modulo N and reverse segments in O(N) time.", "inputs": ["5 2\n1 2 3 4 5", "4 4\n10 20 30 40", "3 7\n1 2 3", "1 5\n99", "6 3\n2 4 6 8 10 12"], "solver": _solve_rotate_left_k},
    {"key": "kadane", "title": "Maximum Subarray Sum (Kadane's Algorithm)", "diff": "hard", "cat": "dp_arrays", "statement": "Find the contiguous non-empty subarray within an array of N integers that has the largest sum.", "in_fmt": "First line: N. Second line: N integers (may be negative).", "out_fmt": "Print the maximum subarray sum.", "constraints": "1 <= N <= 10^5", "expl": "For [-2, 1, -3, 4, -1, 2, 1, -5, 4], the subarray [4, -1, 2, 1] has sum 6.", "req": "Achieve O(N) time complexity using Kadane's algorithm.", "inputs": ["9\n-2 1 -3 4 -1 2 1 -5 4", "3\n-5 -2 -8", "5\n1 2 3 4 5", "4\n5 -2 3 -1", "1\n-7"], "solver": _solve_kadane_max},
    {"key": "two_sum", "title": "Pair With Target Sum Exists", "diff": "medium", "cat": "hashing", "statement": "Given N, target T, and N integers, determine if any two distinct indices sum to T.", "in_fmt": "First line: N T. Second line: N integers.", "out_fmt": "Print YES if such a pair exists, otherwise NO.", "constraints": "1 <= N <= 10^5", "expl": "In [2, 7, 11, 15] with T=9, 2 + 7 = 9 -> YES.", "req": "Solve in O(N) average time using hashing or O(N log N) sorting + two pointers.", "inputs": ["4 9\n2 7 11 15", "4 10\n1 2 3 4", "5 6\n3 3 1 4 9", "1 5\n5", "5 0\n-3 1 4 3 2"], "solver": _solve_two_sum_exists},
    {"key": "mat_sum", "title": "2D Matrix Total Sum", "diff": "easy", "cat": "matrix", "statement": "Given an R x C integer matrix, compute the sum of all R * C elements.", "in_fmt": "First line: R C. Next R lines: C integers each.", "out_fmt": "Print total sum.", "constraints": "1 <= R, C <= 100", "expl": "Sum all rows and columns cleanly.", "req": "Read R*C integers sequentially.", "inputs": ["2 3\n1 2 3\n4 5 6", "1 1\n9", "2 2\n-1 5\n3 -2", "3 2\n1 1\n2 2\n3 3", "2 4\n10 20 30 40\n1 2 3 4"], "solver": _solve_matrix_sum},
    {"key": "mat_diag", "title": "Principal Diagonal Sum of Square Matrix", "diff": "medium", "cat": "matrix", "statement": "Given an N x N matrix, calculate the sum of the main diagonal entries mat[i][i].", "in_fmt": "First line: N. Next N lines: N integers each.", "out_fmt": "Print the principal diagonal sum.", "constraints": "1 <= N <= 100", "expl": "Sum mat[0][0] + mat[1][1] + ... + mat[N-1][N-1].", "req": "Traverse matrix indices where row == col.", "inputs": ["3\n1 2 3\n4 5 6\n7 8 9", "1\n42", "2\n5 1\n2 8", "3\n-1 0 0\n0 -2 0\n0 0 -3", "4\n1 0 0 0\n0 2 0 0\n0 0 3 0\n0 0 0 4"], "solver": _solve_matrix_diag_sum},
    {"key": "vowels", "title": "Count Vowels in a String", "diff": "easy", "cat": "strings", "statement": "Given a single-line string without spaces, count the total number of vowels (a, e, i, o, u, case-insensitive).", "in_fmt": "A single string S of length 1..1000.", "out_fmt": "Print the integer vowel count.", "constraints": "1 <= |S| <= 1000", "expl": "CodePath contains vowels o, e, a -> 3.", "req": "Check lowercase and uppercase vowels.", "inputs": ["CodePath", "rhythm", "AEIOU", "Programming", "hello"], "solver": _solve_count_vowels},
    {"key": "palindrome", "title": "String Palindrome Check", "diff": "easy", "cat": "strings", "statement": "Given a single-word string S, check whether it reads the same forward and backward (case-insensitive).", "in_fmt": "A single word S.", "out_fmt": "Print YES or NO.", "constraints": "1 <= |S| <= 1000", "expl": "Racecar reversed is racecar -> YES.", "req": "Compare characters from both ends using two pointers.", "inputs": ["Racecar", "hello", "madam", "a", "CodePath"], "solver": _solve_palindrome_str},
    {"key": "anagram", "title": "Check Two Strings Are Anagrams", "diff": "medium", "cat": "strings", "statement": "Given two single-word lowercase strings on separate lines, print YES if they are anagrams of each other, else NO.", "in_fmt": "Two lines containing words A and B.", "out_fmt": "Print YES or NO.", "constraints": "1 <= |A|, |B| <= 1000", "expl": "'listen' and 'silent' share the same letter counts -> YES.", "req": "Compare 26-letter frequency arrays or sorted strings.", "inputs": ["listen\nsilent", "hello\nworld", "anagram\nnagaram", "abc\nabcd", "rat\ncar"], "solver": _solve_anagram_check},
    {"key": "freq_char", "title": "Most Frequent Character in String", "diff": "medium", "cat": "hashing", "statement": "Given a non-empty lowercase string S, find the character with highest frequency (break ties alphabetically).", "in_fmt": "A single lowercase string S.", "out_fmt": "Print the character and its frequency separated by a space.", "constraints": "1 <= |S| <= 1000", "expl": "In 'banana', 'a' appears 3 times -> 'a 3'.", "req": "Use a 26-slot frequency array or map.", "inputs": ["banana", "mississippi", "abc", "zzzyy", "codepath"], "solver": _solve_char_freq_max},
    {"key": "lin_search", "title": "Linear Search First Index", "diff": "easy", "cat": "searching", "statement": "Given N, target X, and N integers, find the 0-based index of the first occurrence of X, or -1 if absent.", "in_fmt": "First line: N X. Second line: N integers.", "out_fmt": "Print 0-based index or -1.", "constraints": "1 <= N <= 10^5", "expl": "Target 30 in [10, 20, 30, 40] is at index 2.", "req": "Stop immediately at the first match.", "inputs": ["4 30\n10 20 30 40", "3 99\n1 2 3", "5 5\n5 5 1 2 5", "1 7\n7", "4 -3\n0 -3 4 -3"], "solver": _solve_linear_search},
    {"key": "bin_search", "title": "Binary Search in Sorted Array", "diff": "medium", "cat": "searching", "statement": "Given N, target X, and N distinct sorted integers in ascending order, return the 0-based index of X or -1.", "in_fmt": "First line: N X. Second line: N sorted integers.", "out_fmt": "Print 0-based index or -1.", "constraints": "1 <= N <= 10^5", "expl": "Halve the search interval in O(log N) steps.", "req": "Do not use a linear scan; compute mid = low + (high - low) / 2.", "inputs": ["5 7\n1 3 5 7 9", "4 6\n2 4 8 10", "1 10\n10", "6 1\n1 2 3 4 5 6", "5 100\n10 20 30 40 50"], "solver": _solve_binary_search},
    {"key": "sort_asc", "title": "Sort Integers Ascending", "diff": "medium", "cat": "sorting", "statement": "Given N and an array of N integers, sort the array in non-decreasing order and print it.", "in_fmt": "First line: N. Second line: N integers.", "out_fmt": "Print sorted integers separated by single spaces.", "constraints": "1 <= N <= 10^4", "expl": "[5, 1, 4, 2] sorts to 1 2 4 5.", "req": "Implement a clean sorting routine.", "inputs": ["4\n5 1 4 2", "1\n10", "5\n9 -2 0 4 -2", "6\n6 5 4 3 2 1", "4\n1 2 3 4"], "solver": _solve_sort_ascending},
    {"key": "brackets", "title": "Balanced Parentheses Validator", "diff": "medium", "cat": "stacks", "statement": "Given a string containing '(', ')', '[', ']', '{', '}', print YES if brackets are balanced and properly nested, else NO.", "in_fmt": "A single bracket string S.", "out_fmt": "Print YES or NO.", "constraints": "1 <= |S| <= 10^4", "expl": "'{[()]}' is balanced -> YES; '([)]' -> NO.", "req": "Use a LIFO stack and verify non-empty stack before popping.", "inputs": ["{[()]}", "([)]", "((()))", "{[(])}", "()[]{}"], "solver": _solve_balanced_brackets},
    {"key": "distinct", "title": "Count Distinct Elements", "diff": "medium", "cat": "sets", "statement": "Given N integers, count how many unique integers appear in the input.", "in_fmt": "First line: N. Second line: N integers.", "out_fmt": "Print the count of distinct integers.", "constraints": "1 <= N <= 10^5", "expl": "[1, 2, 2, 3, 1] has 3 unique values.", "req": "Use a set or sorting to eliminate duplicates.", "inputs": ["5\n1 2 2 3 1", "4\n9 9 9 9", "3\n1 2 3", "1\n5", "6\n-1 -1 0 1 2 2"], "solver": _solve_count_distinct},
    {"key": "stairs", "title": "Climbing Stairs Ways (DP)", "diff": "hard", "cat": "dp", "statement": "You are climbing a staircase with N steps. Each step you can climb 1 or 2 steps. Print total distinct ways to reach the top.", "in_fmt": "A single integer N (1 <= N <= 40).", "out_fmt": "Print number of distinct ways.", "constraints": "1 <= N <= 40", "expl": "For N=3: (1+1+1), (1+2), (2+1) -> 3 ways.", "req": "Use dynamic programming recurrence dp[i] = dp[i-1] + dp[i-2].", "inputs": ["3", "1", "2", "5", "10"], "solver": _solve_climb_stairs},
    {"key": "coin_greedy", "title": "Minimum Coins Greedy Change", "diff": "hard", "cat": "greedy", "statement": "Given an integer amount A and canonical denominations [25, 10, 5, 1], compute the minimum number of coins required to make A.", "in_fmt": "A single integer A (0 <= A <= 10^6).", "out_fmt": "Print minimum coin count.", "constraints": "0 <= A <= 10^6", "expl": "41 = 25 + 10 + 5 + 1 -> 4 coins.", "req": "Greedily pick largest denomination first.", "inputs": ["41", "0", "30", "99", "123"], "solver": _solve_coin_greedy},
    {"key": "merge_sorted", "title": "Merge Two Sorted Arrays", "diff": "hard", "cat": "sorting", "statement": "Given two sorted ascending arrays of lengths N and M, merge them into one sorted ascending array.", "in_fmt": "First line: N M. Second line: N sorted integers. Third line: M sorted integers.", "out_fmt": "Print N+M merged sorted integers.", "constraints": "1 <= N, M <= 10^4", "expl": "[1, 4] and [2, 3] merge to 1 2 3 4.", "req": "Use two-pointer linear merge in O(N + M) time.", "inputs": ["2 2\n1 4\n2 3", "3 2\n1 5 9\n2 6", "1 1\n10\n5", "3 3\n1 2 3\n4 5 6", "2 3\n-5 0\n-3 2 8"], "solver": _solve_merge_two_sorted},
]


def _build_problem_from_archetype(
    track_slug: str,
    topic_title: str,
    topic_order: int,
    variant_index: int,
    arch: Dict[str, Any],
    supported_langs: List[str],
) -> Dict[str, Any]:
    # Give every topic problem a distinct contextual framing & unique fingerprint
    difficulty_cycle = arch["diff"]
    if variant_index % 5 == 0:
        difficulty_cycle = "easy"
    elif variant_index % 5 in (1, 2):
        difficulty_cycle = "medium"
    elif variant_index % 5 == 4:
        difficulty_cycle = "hard"

    # Pick unique variant label so every problem in the topic has a non-overlapping title & statement
    contexts = [
        f"Core Challenge ({topic_title})",
        f"Applied Scenario ({topic_title})",
        f"Edge-Case Drill ({topic_title})",
        f"Timed Check ({topic_title})",
        f"Milestone Task ({topic_title})",
    ]
    ctx_tag = contexts[variant_index % len(contexts)]
    title = f"{arch['title']} — {ctx_tag} #{variant_index + 1}"

    statement = (
        f"[Track: {track_slug.upper()} | Topic {topic_order}: {topic_title}] "
        f"{arch['statement']} Ensure your program handles boundary inputs cleanly and matches exact output formatting."
    )

    solver: Callable[[str], str] = arch["solver"]
    raw_inputs: List[str] = arch["inputs"]
    test_cases = []
    for idx, inp in enumerate(raw_inputs):
        expected = solver(inp)
        test_cases.append(
            {
                "input_data": inp,
                "expected_output": expected,
                "is_visible": 1 if idx < 2 else 0,
                "order_index": idx + 1,
            }
        )

    starter = {lang: _starter(lang, f"{arch['title']} ({topic_title})") for lang in supported_langs}
    fp = compute_fingerprint(f"{track_slug}::{topic_title}::{variant_index}::{arch['key']}::{statement}")

    return {
        "title": title,
        "problem_statement": statement,
        "difficulty": difficulty_cycle,
        "input_format": arch["in_fmt"],
        "output_format": arch["out_fmt"],
        "constraints_text": arch["constraints"],
        "sample_input": test_cases[0]["input_data"],
        "sample_output": test_cases[0]["expected_output"],
        "explanation": arch["expl"],
        "requirements": arch["req"],
        "starter_code_json": json.dumps(starter),
        "marks": 10,
        "content_fingerprint": fp,
        "test_cases": test_cases,
    }


def generate_problems_for_topic(
    track_slug: str,
    topic_title: str,
    topic_order: int,
    supported_langs: List[str],
    count: int = 22,
) -> List[Dict[str, Any]]:
    """Return `count` (>= 20) unique coding problems tailored to a topic with visible+hidden test cases."""
    # Rotate starting offset by topic_order so neighboring topics lead with different archetypes
    total_arch = len(ARCHETYPES)
    offset = (topic_order * 3) % total_arch
    problems: List[Dict[str, Any]] = []
    for i in range(count):
        arch = ARCHETYPES[(offset + i) % total_arch]
        problems.append(
            _build_problem_from_archetype(
                track_slug=track_slug,
                topic_title=topic_title,
                topic_order=topic_order,
                variant_index=i,
                arch=arch,
                supported_langs=supported_langs,
            )
        )
    return problems
