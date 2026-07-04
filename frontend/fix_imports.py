import os

files = [
  'd:/Cafe/frontend/src/pages/AdminDashboard.tsx',
  'd:/Cafe/frontend/src/pages/AdminLogin.tsx',
  'd:/Cafe/frontend/src/pages/CartPage.tsx',
  'd:/Cafe/frontend/src/pages/CustomerBill.tsx',
  'd:/Cafe/frontend/src/pages/MenuPage.tsx'
]
for f in files:
    with open(f, 'r', encoding='utf-8') as file:
        content = file.read()
    if 'useTheme' not in content:
        lines = content.split('\n')
        # Insert after the first import statement
        for i, line in enumerate(lines):
            if line.startswith('import '):
                lines.insert(i+1, "import { useTheme } from '../theme/ThemeProvider';")
                break
        with open(f, 'w', encoding='utf-8') as file:
            file.write('\n'.join(lines))
        print(f'Updated {f}')

# Fix main.tsx unused React
main_path = 'd:/Cafe/frontend/src/main.tsx'
with open(main_path, 'r', encoding='utf-8') as file:
    content = file.read()
if 'import React, { StrictMode }' in content:
    content = content.replace('import React, { StrictMode }', 'import { StrictMode }')
    with open(main_path, 'w', encoding='utf-8') as file:
        file.write(content)
