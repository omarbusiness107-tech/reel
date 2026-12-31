# def search(nums, target) :
#     i = (len(nums) -1)// 2
#     n=0
#     while True:
#         n+=1
#         if n==10:
#             return 'noooo'
#         if i >= len(nums) or i < 0:
#             return -1
#         prev = i
#         print(i,nums[i])
#         if nums[i] < target:
#             i = i + (i//2)
#             if i == 1 or i == 0:
#                 i+=1
#                 continue
#             cur = i
#             if cur - prev == 1 and nums[cur] != target:
#                 return -1
#             continue
#         elif nums[i] > target:
#             i = i - (i//2)
#             if i == 1 or i == 0:
#                 i-=1
#                 continue
#             cur = i
#             if prev - cur == 1 and nums[cur] != target:
#                 return -1

#         else:
#             return i

# def search(nums, target) :
#     l=0
#     r=len(nums)

#     while l<=r:
#         m = (l+ (r-l)// 2)
#         if nums[m] == target:
#             return m
#         elif nums[m] < target:
#             l = m+1
#         else:
#             r = m-1

#     return -1


# nums = [-1,0,2,4,6,8]
# # nums = [-1,0,5]
# target = 2

# print(search(nums,target))
# # print(int(1/2))



# import math
# def minEatingSpeed(piles, h):
#     r = max(piles)
#     l = 1
#     k = float('inf')

#     while l <= r:
#         mid = l + (r-l) // 2
#         totHours = 0

#         for p in piles:
#             totHours += math.ceil(p / mid)

#         if totHours > h:
#             l = mid + 1
#         elif totHours <= h:
#             r = mid - 1
#             k = min(k,mid)
        
#     return k


# piles = [1,4,3,2]
# h = 9

# piles = [25,10,23,4]
# h = 4

# print(minEatingSpeed(piles,h))







# def findMin(nums):
#     r = len(nums)-1
#     l = 0

#     while l <= r:
#         mid = l + (r-l)//2
#         print(l,r,mid)

#         if l == r and l == mid:
#             return nums[mid]
        
#         if nums[l] > nums[r]:
#             l = mid
#         elif nums[l] < nums[r]:
#             r = mid



# def search(nums,target):
#     l = 0 
#     r = len(nums) - 1

#     while l < r:
#         mid = (l+r) // 2

#         if nums[mid] > nums[r]:
#             l = mid + 1
#         else:
#             r = mid
    
#     minNum = l

#     if nums[minNum] == target:
#         return minNum
#     elif target > nums[len(nums) - 1]:
#         l = 0
#         r = minNum - 1
#     else:
#         l = minNum + 1
#         r = len(nums) - 1

#     while l <= r:
#         mid = (l+r) // 2

#         if nums[mid] == target:
#             return mid
#         elif nums[mid] > target:
#             r = mid - 1
#         else:
#             l = mid + 1

#     return -1

# nums = [3,4,5,6,1,2]
# target = 4

def findMedianSortedArrays(nums1, nums2):
    if len(nums1) > len(nums2):
        nums1 , nums2 = nums2 , nums1

    m = len(nums1)
    n = len(nums2)
    total = m + n
    half = (total // 2) 

    l1 = -1
    r1 = m-1
    while True:
        i = (l1 + r1) // 2
        j = half - i - 2

        print(i,j)

        if i < 0 :
            al = float('-inf')
        else:
            al = nums1[i]

        if i >= m-1:
            ar = float('inf')
        else:
            ar = nums1[i+1]

        if j < 0 :
            bl = float('-inf')
        else:
            bl = nums2[j]
            
        if j >= n-1:
            br = float('inf')
        else:
            br = nums2[j+1]

        if al <= br and ar >= bl:
            print(i,j)
            print(al,ar)
            print(bl,br)
            if total % 2 == 0:
                return (min(ar,br) + max(al,bl)) / 2
            else:
                return min(ar,br)
        elif al > br:
            r1 = i - 1
        elif ar < bl:
            l1 = i + 1


# def findMedianSortedArrays(nums1, nums2):

#     if len(nums1) > len(nums2):
#         nums1, nums2 = nums2, nums1

#     m = len(nums1)
#     n = len(nums2)
#     total = m + n
#     half = total // 2

#     l1 = -1
#     r1 = m - 1

#     while True:
#         i = (l1 + r1) // 2
#         j = half - i - 2

#         if i < 0:
#             al = float('-inf')
#         else:
#             al = nums1[i]

#         if i >= m - 1:
#             ar = float('inf')
#         else:
#             ar = nums1[i + 1]

#         if j < 0:
#             bl = float('-inf')
#         else:
#             bl = nums2[j]

#         if j >= n - 1:
#             br = float('inf')
#         else:
#             br = nums2[j + 1]

#         if al <= br and ar >= bl:
#             if total % 2 == 0:
#                 return (min(ar, br) + max(al, bl)) / 2
#             else:
#                 return min(ar, br)

#         elif al > br:
#             r1 = i - 1
#         else:
#             l1 = i + 1

# nums1 = [1, 3, 8]
# nums2 = [2, 4, 7, 10, 12]

nums1 = [1, 3, 8, 9]
nums2 = [2, 4, 5, 6, 7, 10]

nums1 = [1,2]
nums2 = [3]

nums1 = [1,3]
nums2 = [2,4]

nums1=[1,2]
nums2=[3,4]

print(findMedianSortedArrays(nums1,nums2))
