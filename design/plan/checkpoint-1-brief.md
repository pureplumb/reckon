# Checkpoint

Review and propose an optimal, complete, design for this library.  Write you report to `checkpoint-design-1.md`. Do not write code until the design is approved.

Goal: A library to provide accurate, realistic projections of a retirement portfolio over time.

## Requirements
Review the current design documents. Take into consideration:
- A complete balance sheet to make the most accurate projection. Should include:
  - Accounts: IRA, Roth, Bond ladder.  Each may have a different rate of return
  - Contributions 
  - Income: Pension, Military Retirement, Social Security, RMDs.  May or may not be inflation adjusted
  - Expenses: Taxes (fed and state), Medicare, IRMAA's, Housing, Debt, etc...
- Minimal external dependencies. Ideally none.
- Thorough testing
- Provide design and code "explainers" to minimize comprehension debt as the library grows
- Accompanying documentation that can be used in the consuming app that makes it easy for users to understand terminology, concepts, and the inputs and outputs. Assume users are not financial experts.
- Support single or married portfolios


## Considerations
- We mention a potential return rate for each account.  Would it better to use a single conservative rate across the whole portfolio?  This is what MaxiFi does.
- Is there value to adding VPW? Can we use it to calculate a discretionary spending floor? 


## Creativity
- Feel free to be creative.  How can this library fill the gap in current popular retirement apps/calculators while being accurate and trust-worthy in its calculations.
- Double check yourself.  Prove a proposal is mathematically sound and verifiable.
- How might a professional financial investor/advisor design such a library? What would they want? What best practices might they use?  
- Are there novel new ideas from recent research the could be incorporated?