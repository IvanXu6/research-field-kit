from router import route

actual = route(35)
if actual != "human":
    raise AssertionError((35, "human", actual))
print("PASS at 35")
