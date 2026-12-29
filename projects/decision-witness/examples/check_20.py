from router import route

actual = route(20)
if actual != "human":
    raise AssertionError((20, "human", actual))
print("PASS at 20")
